/*
 * power-plant-sim / core engine
 * RBMK-1000 を中心とした発電プラント・シミュレーションの根本エンジン。
 * 純JavaScript・依存なし。ブラウザ (window.PowerPlantSim) と Node (module.exports) の両対応。
 *
 * 注意: 本コードは教育・ゲーム用途のオリジナル実装です。
 * SimGenics『Chernobyl: The Legacy Continues』のコード・マニュアル本文・画像は
 * 一切含みません。系統の考え方のみを参考に、集中定数モデルで再設計したものです。
 * 実プラントの運転訓練・運転操作には使用できません。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }

  // ---------------------------------------------------------------- 定数
  var BETA_GROUPS = [ // 6群遅発中性子: 分率 beta_i と崩壊定数 lambda_i [1/s] (U-235 熱中性子核分裂の代表値)
    { beta: 0.00021, lambda: 0.0124 },
    { beta: 0.00141, lambda: 0.0305 },
    { beta: 0.00127, lambda: 0.111 },
    { beta: 0.00255, lambda: 0.301 },
    { beta: 0.00074, lambda: 1.14 },
    { beta: 0.00027, lambda: 3.01 }
  ];
  var BETA_TOTAL = BETA_GROUPS.reduce(function (s, g) { return s + g.beta; }, 0); // ≈0.00645

  // 崩壊熱: ANS-5.1 (U-235 熱中性子核分裂・長時間運転後の平衡) の崩壊熱曲線を、指数関数の和 (9 群) で表したもの。
  // 各群は在庫量 D_i (定格比) を dD_i/dt = λ_i (a_i・n − D_i) で追い、崩壊熱は ΣD_i。
  // 定常では Σa_i ≈ 0.0677 (停止直後の崩壊熱 ≈ 出力の 6.8%)。近似曲線は ANS-5.1 の代表値に対し
  // 1 秒〜1e5 秒で ±1.3% 以内 (1e6 秒で +14% 程度まで広がる。訓練の時間範囲では十分)。
  // 旧モデル (0.07・n への一次遅れ τ=900 秒) は停止後の形が実曲線と大きく違うため置き換えた (2026-12-09 物理改善 第1段)。
  var DECAY_GROUPS = [
    { a: 0.00523, lambda: 0.5 }, { a: 0.00713, lambda: 0.12 }, { a: 0.00834, lambda: 0.03 },
    { a: 0.00864, lambda: 0.007 }, { a: 0.00812, lambda: 0.0016 }, { a: 0.00561, lambda: 0.00035 },
    { a: 0.00683, lambda: 0.00007 }, { a: 0.00433, lambda: 0.000014 }, { a: 0.01351, lambda: 0.0000003 }
  ];
  var DECAY_TOTAL = DECAY_GROUPS.reduce(function (s, g) { return s + g.a; }, 0); // ≈0.0677

  var LN2 = Math.log(2);
  var LAMBDA_I = LN2 / (6.57 * 3600);   // ヨウ素135 半減期 6.57h
  var LAMBDA_XE = LN2 / (9.17 * 3600);  // キセノン135 半減期 9.17h
  var GAMMA_I = 0.0639, GAMMA_XE = 0.00228; // 核分裂あたり収率
  var XE_BURN_FULL = 0.10 / 3600;       // 定格出力でのキセノン燃焼 (中性子吸収) レート [1/s] 相当
  var LAMBDA_PM = LN2 / (53.1 * 3600);  // プロメチウム149 半減期 53.1h (サマリウム149の親核種)

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

  // 制御棒のホウ素価値曲線: 挿入初期は軸方向フラックス分布のため微分価値が小さい
  function rodWorthFrac(x) { var s = smoothstep(x); return s * s; }

  var NukeInst = global.PPNukeInst || (typeof require === 'function' ? (function () { try { return require('./nuke-inst.js'); } catch (e) { return null; } })() : null);

  // 制御棒群の反応度重み(C=中心起動群 20%, A群 40%, B群 40%)と 3 段引抜速度(遅/中/速)
  // med の速度 1/120 は従来実装と同一で、既存の全試験・自動制御との互換を保つ。
  var ROD_GROUPS = ['C', 'A', 'B'];
  var ROD_WEIGHTS = { C: 0.60, A: 0.20, B: 0.20 };   // 中心群で臨界にできる (原作の Center Core Only。2026-12-16)
  var ROD_STROKE_CM = 700;
  var COLD_SOURCE = 2e-6;   // 冷態停止からの起動用の中性子源 [定格比/s]
  var ROD_BLOCK_ORM_MIN = 15;      // ORM がこれより少ないと引抜阻止 [等価本数]
  var ROD_BLOCK_FLOW_MIN = 0.30;   // 主循環流量がこれより少ないと引抜阻止 (定格比。ポンプ 2 台分に満たない)
  var ROD_SPEEDS = {
    slow: { rate: 1 / 480, step: 0.0025 }, // 遅: 約 1.5 cm/s, 1 ステップ 1.75 cm (中心群で約 9 pcm)
    med:  { rate: 1 / 120, step: 0.012 },  // 中: 約 5.8 cm/s (従来同等), 1 ステップ 8.4 cm
    fast: { rate: 1 / 45,  step: 0.040 }   // 速: 約 15.6 cm/s, 1 ステップ 28 cm
  };

  // 黒鉛先端 (グラファイト・ディスプレーサ) の反応度寄与の形:
  // 引抜き位置から挿入し始めると、まず水柱が黒鉛に置き換わり正の寄与が増え、
  // さらに挿入すると黒鉛が炉心下部を抜けて寄与は消える。
  function graphiteTipFrac(x) {
    var rise = clamp((x - 0.05) / 0.40, 0, 1);   // 0.05→0.45 で立ち上がる
    var fall = 1 - clamp((x - 0.60) / 0.40, 0, 1); // 0.60→1.00 で消える
    return rise * fall;
  }

  // 棒が静かに動く時の反応度 (2026-12-23)。棒は 1 本ずつ動かすので、引き抜けば必ず増え、入れれば必ず減る。
  // 前は、挿入 45% より引いた所で黒鉛の項が勝ち、引くほど反応度が減っていた (自動制御が逆に効き、出力が落ちた)。
  // 45% より入った所は前と同じ値。45% より引いた所は、炉心の端なので 1 本の効きが小さくなる
  var ROD_LOW_X = 0.45, ROD_LOW_GAIN = 800;
  function rodStaticPcm(d, xEff, x) {
    var t = d.graphiteTipPcm;
    if (!t) return -d.rodWorthPcm * rodWorthFrac(xEff);
    if (xEff < ROD_LOW_X) {
      var u = xEff / ROD_LOW_X, top = -d.rodWorthPcm * rodWorthFrac(ROD_LOW_X) + t + ROD_LOW_GAIN * (1 - u * u);
      return top - t * (1 - Math.min(1, graphiteTipFrac(Math.max(x, ROD_LOW_X))));   // 急に入れた棒は、黒鉛が抜ける分が先に効く
    }
    return -d.rodWorthPcm * rodWorthFrac(xEff) + t * graphiteTipFrac(Math.max(x, ROD_LOW_X));
  }
  // 全制御棒を一度に入れた時 (AZ-5・AZ-1) の黒鉛先端の効果: 引き抜いた棒の下の水柱 (約 1.25 m) に黒鉛が入り、入り始めの約 2 秒だけ反応度が増える。
  // 深く引き抜いた棒が多い (ORM が少ない) ほど大きい。x0 = 入り始めた位置
  function tipScramFrac(x0, x) {
    var y = x - x0, b = y <= 0 ? 0 : y < 0.10 ? y / 0.10 : Math.max(0, 1 - (y - 0.10) / 0.20);
    return clamp((TIP_SCRAM_X - x0) / TIP_SCRAM_X, 0, 1) * b;
  }
  var TIP_SCRAM_X = 0.50;

  // ---------------------------------------------------------------- プラント定義
  // 将来プラントはこの定義オブジェクトを差し替えて同じインターフェースで扱う。
  // 熱水力モジュールの差異が大きいプラント (汽力/GTCC/水力) は thermalModule を差し替える想定。
  var PLANT_DEFINITIONS = {
    rbmk1000: {
      id: 'rbmk1000', name: 'RBMK-1000', thermalModule: 'reactor',
      ratedThermalMW: 3200, ratedElectricMW: 1000,
      beta: BETA_TOTAL, generationTime: 0.001, // 中性子世代時間 [s]
      rodWorthPcm: 5500,          // 制御棒 (ホウ素) の全価値
      graphiteTipPcm: 3500,       // 棒の下の黒鉛が水を押しのける分 (静かな位置の反応度に入っている)
      tipScramPcm: 1800,          // 全制御棒を一度に入れた時の黒鉛先端の効果 (全引抜から。ORM が少ないほど大きい)
      boronLagTau: 4.0,           // ホウ素の有効挿入遅れ [s] (軸方向歪みの簡略表現)
      voidCoeffPcm: 1800,         // ボイド係数: ボイド率 +1.0 あたり [pcm] (RBMKは正)
      fuelTempCoeffPcmPerK: -1.1, // 燃料温度係数 (ドップラー等)
      coolantTempCoeffPcmPerK: -0.6,
      xenonWorthPcm: -2800,       // 定格平衡キセノンの価値
      samariumWorthPcm: -650,     // 定格平衡サマリウムの価値
      pumpsTotal: 8, pumpsRatedRunning: 6, // 主循環ポンプ: 2ループ×4台, 定格時6台運転
      drumPressureRatedMPa: 7.0, coolantRatedC: 270, fuelRatedC: 920,
      ormScaleRods: 30,           // ORM換算用の等価棒本数スケール
      azInsertionSeconds: 18     // AZ-5 全挿入所要時間 (史実の約18秒)
    },
    pwr: { // 拡張用プレースホルダ定義 (炉物理コアは共用、熱水力は一次系モデルを別途実装予定)
      id: 'pwr', name: 'PWR (拡張予定)', thermalModule: 'reactor',
      ratedThermalMW: 3400, ratedElectricMW: 1150,
      beta: BETA_TOTAL, generationTime: 0.00002,
      rodWorthPcm: 7000, graphiteTipPcm: 0, boronLagTau: 0.5,
      voidCoeffPcm: -1800, fuelTempCoeffPcmPerK: -2.5, coolantTempCoeffPcmPerK: -18,
      xenonWorthPcm: -2600, samariumWorthPcm: -600,
      pumpsTotal: 4, pumpsRatedRunning: 4,
      drumPressureRatedMPa: 15.5, coolantRatedC: 300, fuelRatedC: 880,
      ormScaleRods: 30, azInsertionSeconds: 3
    },
    bwr: { // 拡張用プレースホルダ定義 (再循環流量による出力制御を別途実装予定)
      id: 'bwr', name: 'BWR (拡張予定)', thermalModule: 'reactor',
      ratedThermalMW: 3300, ratedElectricMW: 1100,
      beta: BETA_TOTAL, generationTime: 0.00004,
      rodWorthPcm: 9000, graphiteTipPcm: 0, boronLagTau: 0.5,
      voidCoeffPcm: -1200, fuelTempCoeffPcmPerK: -2.2, coolantTempCoeffPcmPerK: -8,
      xenonWorthPcm: -2500, samariumWorthPcm: -600,
      pumpsTotal: 2, pumpsRatedRunning: 2,
      drumPressureRatedMPa: 7.1, coolantRatedC: 278, fuelRatedC: 900,
      ormScaleRods: 30, azInsertionSeconds: 4
    }
    // steam (汽力火力) / gtcc / hydro は thermalModule を差し替える拡張点として SPEC.md に設計のみ記載。
  };

  // ---------------------------------------------------------------- 初期条件 (IC)
  // SimGenics版の「ICファイルで難易度段階を選ぶ」考え方を参考にしたオリジナル定義。
  var INITIAL_CONDITIONS = {
    rated: {
      id: 'rated', name: '定格運転中', difficulty: 1,
      powerFrac: 1.0, rodInsertion: 0.60, pumpsRunning: 6,
      iodine: 1.0, xenon: 1.0, promethium: 1.0, samarium: 1.0,
      saturationFactor: 1.0, turbineValve: 1.0, gridDemandMW: 1000
    },
    low_power_test: {
      id: 'low_power_test', name: '低出力・キセノン蓄積 (1986年試験開始相当)', difficulty: 4,
      powerFrac: 0.0625, rodInsertion: 0.30, pumpsRunning: 8,
      iodine: 0.95, xenon: 0.55, promethium: 1.0, samarium: 1.0,
      saturationFactor: 1.6, turbineValve: 0.09, gridDemandMW: 200
    },
    cold_shutdown: {
      id: 'cold_shutdown', name: '冷態停止 (完全停止)', difficulty: 2,
      powerFrac: 1e-6, rodInsertion: 1.0, pumpsRunning: 0,
      iodine: 0.0, xenon: 0.0, promethium: 0.0, samarium: 0.6,
      saturationFactor: 1.0, turbineValve: 0.0, gridDemandMW: 0,
      cold: true, decayHours: 168   // 停止して約 1 週間。崩壊熱は停止時冷却で除いている。止めると崩壊熱で昇温・昇圧する (原作の起動手順)
    },
    // 高温待機: 定格運転から止めて約 2 日。炉は未臨界で、冷却材は高温・高圧のまま(崩壊熱で保つ)。主循環ポンプ 4 台、タービンはターニング。
    // キセノンはヨウ素の山を越えて減りかけ。起動の物理は冷態停止と同じ(中性子源・保持点・ECP)で、cold を使い、hot で温度と圧力を置く
    hot_standby: {
      id: 'hot_standby', name: '高温待機 (停止後 約2日)', difficulty: 3,
      powerFrac: 1e-6, rodInsertion: 1.0, pumpsRunning: 4,
      iodine: 0.0, xenon: 0.0, promethium: 0.0, samarium: 0.6,
      saturationFactor: 1.0, turbineValve: 0.0, gridDemandMW: 0,
      cold: true, hot: { pressureMPa: 6.4, hours: 48, iodine: 0.05, xenon: 0.55, promethium: 0.4, samarium: 1.0 }
    }
  };

  function rbmkSatTempC(pMPa) {
    // 飽和水温度の簡易IF97補間 (0.101MPa=99.6℃〜7.0MPa=285.8℃)
    var pts = [[0.05,81.3],[0.1013,99.6],[0.25,127.4],[0.5,151.8],[1.0,179.9],[2.0,212.4],[3.5,242.6],[5.0,263.9],[7.0,285.8],[9.5,307.3]];
    var p = clamp(pMPa, pts[0][0], pts[pts.length - 1][0]);
    for (var i = 0; i < pts.length - 1; i++) {
      if (p <= pts[i + 1][0]) {
        var f = (Math.log(p) - Math.log(pts[i][0])) / (Math.log(pts[i + 1][0]) - Math.log(pts[i][0]));
        return pts[i][1] + f * (pts[i + 1][1] - pts[i][1]);
      }
    }
    return pts[pts.length - 1][1];
  }

  // ---------------------------------------------------------------- シミュレータ本体
  function Simulator(def, ic) {
    this.def = def;
    this.ic = ic;
    this.rodModel = 2;   // 棒の反応度の表し方の版 (保存の読込で使う)
    this.t = 0; // シミュレーション内経過時間 [s]

    var n0 = ic.powerFrac, isCold = !!ic.cold;
    this.n = n0; // 中性子出力 (定格比)
    this.C = BETA_GROUPS.map(function (g) {
      return g.beta / (def.generationTime * g.lambda) * n0; // 平衡先行核濃度 (相対)
    });
    this.thermalFrac = n0;      // 熱出力 (定格比) — 燃料からの除熱の遅れを含む
    this.decayGroups = DECAY_GROUPS.map(function (g) { return g.a * n0; }); // 崩壊熱の群在庫 (IC の出力で平衡)
    this.decayHeatFrac = DECAY_TOTAL * n0; // 崩壊熱 (定格比) 初期値
    this.iodine = ic.iodine; this.xenon = ic.xenon;
    this.promethium = ic.promethium; this.samarium = ic.samarium;

    this.rodX = ic.rodInsertion;      // 制御棒の加重平均物理位置 0=全引抜, 1=全挿入
    this.rodXeff = ic.rodInsertion;   // ホウ素の加重平均有効位置 (遅れあり)
    this.rodTarget = ic.rodInsertion;
    this.rodGroups = { C: ic.rodInsertion, A: ic.rodInsertion, B: ic.rodInsertion };
    this.rodGroupsEff = { C: ic.rodInsertion, A: ic.rodInsertion, B: ic.rodInsertion };
    this.rodTargets = { C: ic.rodInsertion, A: ic.rodInsertion, B: ic.rodInsertion };
    this.rodGroup = 'ALL';            // 選択中の棒群: 'ALL' | 'C'(中心) | 'A' | 'B'
    this.rodSpeed = 'med';            // 引抜速度: 'slow' | 'med' | 'fast'
    this.azActive = false; this.scramLatched = false;
    this.az1Active = false;   // АЗ-1: 出力を 60% まで下げる保護 (チェルノブイリ発電所 運転規程 p.54-55)

    this.pumpsCommanded = ic.pumpsRunning;
    this.pumpSpeedFrac = ic.pumpsRunning / def.pumpsRatedRunning; // 流量比 (定格流量=1)
    this.flowFrac = Math.max(this.pumpSpeedFrac, 0.02);

    // 熱水力の初期値を平衡に置く (起動直後に無意味な過渡を起こさないため)
    this.drumPressureMPa = isCold ? 0.101 : def.drumPressureRatedMPa * (0.80 + 0.20 * n0);
    this.pressureSetMPa = isCold ? def.drumPressureRatedMPa : this.drumPressureMPa;
    this.voidFrac = isCold ? 0 : this._voidTarget();
    this.coolantTempC = isCold ? 35 : this._coolantTarget();
    this.fuelTempC = this.coolantTempC + (def.fuelRatedC - def.coolantRatedC) * this.thermalFrac;
    this.drumLevel = 0;           // 真の水位偏差 [任意単位 -1..+1]
    this.swell = 0;               // シュリンク/スウェルによる見かけ水位
    this.feedFlowFrac = isCold ? 0 : n0; this.feedAuto = true; this.feedValve = isCold ? 0 : 0.6;
    this.turbineValve = ic.turbineValve; this.turbineTripped = isCold;
    this.electricMW = isCold ? 0 : def.ratedElectricMW * n0;   // 定格で落ち着く値 (熱出力 3200 MW → 1000 MW) から始める
    this.gridDemandMW = ic.gridDemandMW;

    this.alarms = []; this.events = [];
    this.damaged = false; this.exploded = false;
    // 核計装(起動・中間・出力の 3 レンジ、7 チャンネル。js/nuke-inst.js)と引抜阻止(第2段階)
    this.nis = NukeInst && NukeInst.nisCreate ? NukeInst.nisCreate(n0, 20261208) : null;
    this.rodBlock = false; this.rodBlockWhy = [];
    this.maxPowerFrac = n0;
    // 物理起動(第3段階): 臨界予測棒位置 ECP・1/M・保持点。始めは切で、手順書どおり「入」を押す(2026-12-27)
    this.su = newStartup(false, n0);
    this.lfd = newLocal(this.n >= 0.1);   // 出力運転中は局所自動制御を入れておく(実機の運転どおり)

    // 故障注入 (トラブル対応システム, core/DESIGN-trouble.md §1。コア版 engine.js と同一セマンティクス)
    this.faultList = [];
    this._faultSeq = 0;
    this.sensorState = {};
    this.faultState = null;
    this._recomputeFaults();

    // 発電所の残りの系統 (js/rbmk-bop.js) から入る値。無い時は従来どおりに動く既定値。
    this.ext = {
      feedCap: 1,          // 給水ポンプ・脱気器から見た給水能力 (0..1)
      feedValveMax: 1,     // 給水弁の上限 (起動弁使用時は小さい)
      feedOneElement: false, // 分離器水位の 1 要素制御 (蒸気流量の先行信号なし)
      levelSet: 0,         // 分離器水位の設定 [任意単位]
      eccsFrac: 0,         // ECCS 注水量 (定格給水比)
      burnupPcm: 0,        // 燃焼度による反応度 (起動時を 0 とする)
      fuelTempAdd: 0,      // 出力分布の偏りによる燃料温度の上乗せ [℃, 定格時]
      sdcFrac: 0,          // 停止時冷却の除熱 (定格熱出力比)
      drainFrac: 0,        // 炉ドレン (定格給水比)
      dumpAvail: true,     // 主蒸気ダンプ (復水器へ) が使えるか
      dumpManual: null,    // 手動時のダンプ開度 (null = 自動)
      genOnline: null,     // 発電機の遮断器 (null = 従来どおり常に並列)
      turbineValveMax: 1,  // タービン弁の上限 (起動弁使用時は小さい)
      elecEff: 1,          // 復水器真空などによる効率
      autoScram: true,     // 保護系の自動 AZ
      rodBlockByp: false   // 制御棒引抜阻止の除外(インターロック 65-01)
    };

    // 初期状態で総反応度が 0 になるよう、未モデル化分 (燃焼度・濃縮度分布等) を相殺する
    // 冷態停止では未臨界余裕 (-3200 pcm) を持たせ、棒引抜で臨界→定格 (棒60%) へ到達できるようにする
    this.reactivityOffsetPcm = 0;
    this.reactivityOffsetPcm = -this._reactivityBreakdown().totalPcm - (isCold ? 3200 : 0);
    // 冷態停止は長く止まっている状態: 中性子は中性子源と未臨界の釣り合い n = S·Λ/(−ρ) に置く(先行核も釣り合い)。
    // 2026-12-08 ユーザーが決めた(読み込み直後に出力が下がり続け、周期・起動率が負を示していたため)
    if (isCold) {
      var rho0 = this._reactivityBreakdown().totalPcm * 1e-5;
      if (rho0 < 0) {
        var nEq = Math.max(COLD_SOURCE * def.generationTime / -rho0, 1e-9);
        this.n = nEq; this.thermalFrac = nEq; this.maxPowerFrac = nEq;
        this.decayGroups = DECAY_GROUPS.map(function (g) { return g.a * nEq; }); this.decayHeatFrac = DECAY_TOTAL * nEq;
        this.C = BETA_GROUPS.map(function (g) { return g.beta / (def.generationTime * g.lambda) * nEq; });
        if (NukeInst && NukeInst.nisCreate) this.nis = NukeInst.nisCreate(nEq, 20261208);
        this.su = newStartup(false, nEq); this.lfd = newLocal(false);
      }
    }
    if (isCold && ic.hot) this._hotStandby(ic.hot);
    else if (isCold && ic.decayHours) {
      var dsec = ic.decayHours * 3600;
      this.decayGroups = DECAY_GROUPS.map(function (g) { return g.a * Math.exp(-g.lambda * dsec); });
      this.decayHeatFrac = this.decayGroups.reduce(function (a, b) { return a + b; }, 0);
      this.thermalFrac = Math.max(this.n, this.decayHeatFrac);
    }
    // 未飽和(水張り)で冷えている状態か。沸騰が始まると外れ、減圧して停止時冷却で冷やすと戻る (2026-12-15)
    this.subcool = isCold && this.coolantTempC < rbmkSatTempC(this.drumPressureMPa) - 0.5;
  }

  // 高温待機の初期値: 冷態停止の基準(反応度の相殺は冷えて Xe の無い状態で決めた)から、温度・圧力・Xe・崩壊熱を実際の値に置く。
  // その分の負の反応度(温度・Xe)はそのまま残るので、冷態停止より深い未臨界から起動する
  Simulator.prototype._hotStandby = function (h) {
    var def = this.def, sec = h.hours * 3600;
    this.iodine = h.iodine; this.xenon = h.xenon; this.promethium = h.promethium; this.samarium = h.samarium;
    this.drumPressureMPa = h.pressureMPa;
    this.coolantTempC = rbmkSatTempC(h.pressureMPa);
    this.fuelTempC = this.coolantTempC;
    // 崩壊熱: 定格で長く運転した後、h.hours 経った群在庫
    this.decayGroups = DECAY_GROUPS.map(function (g) { return g.a * Math.exp(-g.lambda * sec); });
    this.decayHeatFrac = this.decayGroups.reduce(function (a, b) { return a + b; }, 0);
    this.thermalFrac = this.decayHeatFrac;
    this.voidFrac = this._voidTarget();
    // 中性子は、新しい(深い)未臨界と中性子源の釣り合いに置き直す
    var rho0 = this._reactivityBreakdown().totalPcm * 1e-5;
    var nEq = Math.max(COLD_SOURCE * def.generationTime / Math.max(-rho0, 1e-6), 1e-9);
    this.n = nEq; this.maxPowerFrac = nEq;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (def.generationTime * g.lambda) * nEq; });
    if (NukeInst && NukeInst.nisCreate) this.nis = NukeInst.nisCreate(nEq, 20261208);
    this.su = newStartup(false, nEq);   // 物理起動は手順書どおり「入」を押してから
  };

  // ---- 局所中性子束(第3段階の 3): 4 象限(I〜IV)× 上下 2 層 = 8 領域 ----
  // 炉の中の検出器(ロジウムの自己出力形。応答の遅れ 60 s)が読む。領域の形 = 径方向(燃焼度・A/B 群の位置の差・局所棒)× 軸方向(棒は上から入る・ボイド)。
  // A 群は象限 I・III、B 群は II・IV に多いとする。局所自動制御(ЛАР)は中性子束 10% 以上で 4 象限の局所棒を動かして径方向の偏りを打ち消す
  // (局所棒の和は 0 にして、炉全体の反応度は変えない。全体は自動制御棒の役目)。
  var LF_TAU = 60, LF_LAR_MIN = 0.10, LF_LAR_GAIN = 1 / 90, LF_TRIM_MAX = 0.15, LF_HIGH = 1.12, LF_SIG_MIN = 0.005;
  var LF_GROUP = ['A', 'B', 'A', 'B'];
  // 局所の Xe 振動: 領域ごとに I-135・Xe-135 を持ち(式は炉全体と同じ、中性子束は領域の値)、Xe の多い領域は中性子束が下がる。
  // 強さは径方向 3.3・軸方向 2.5(2 領域の模型で決めた。定格では径方向は周期約 26 時間でゆっくり育ち、局所自動制御が抑える。軸方向は減衰。出力が低いほど安定)。
  // 炉全体の Xe の反応度は今までどおり this.xenon(領域の差は形だけを変える)
  var LF_KXR = 3.3, LF_KXA = 2.5;
  function newLocal(lar) { return { ind: null, trim: [0, 0, 0, 0], lar: !!lar, act: false, lim: false, I: null, X: null }; }
  function xeEq(f) { return (LAMBDA_XE + XE_BURN_FULL) * f / (LAMBDA_XE + XE_BURN_FULL * f); }
  Simulator.prototype._localShape = function () {
    var q = (this.ext && this.ext.quadRel) || [1, 1, 1, 1], g = this.rodGroupsEff || this.rodGroups || { A: this.rodX, B: this.rodX };
    var lf = this.lfd, xm = (g.A + g.B) / 2, rad = [], m = 0, i;
    // Xe の効き = 領域の Xe と「定格の形(軸方向 −5%・燃焼度の象限差)で釣り合った時の Xe」の差。形の式は定格の釣り合いの Xe 込みで合わせてあるので、
    // 定格で釣り合っていれば形は変わらない。棒で形を変えた時は、Xe が実際に動くにつれて(数時間かけて)効いてくる
    var X = lf.X, dq = [0, 0, 0, 0], dU = 0, dL = 0, n = Math.max(this.n, 0), e0 = xeEq(n);
    if (X && e0 > 1e-6) {
      var qm = (q[0] + q[1] + q[2] + q[3]) / 4, d = [], dm = 0, xs = this.xenon / e0, b = [];
      for (i = 0; i < 8; i++) b[i] = q[i % 4] / qm * (i < 4 ? 0.95 : 1.05);
      for (i = 0; i < 8; i++) { d[i] = X[i] - xs * xeEq(n * b[i]); dm += d[i] / 8; }
      for (i = 0; i < 4; i++) { dq[i] = (d[i] + d[4 + i]) / 2 - dm; dU += d[i] / 4 - dm / 4; dL += d[4 + i] / 4 - dm / 4; }
    }
    for (i = 0; i < 4; i++) { rad[i] = q[i] * Math.exp(-0.8 * (g[LF_GROUP[i]] - xm)) * (1 + lf.trim[i]) * Math.exp(-LF_KXR * dq[i]); m += rad[i] / 4; }
    var ao = clamp(-0.05 - 0.5 * (this.rodX - 0.6) + 0.3 * ((this.voidFrac || 0) - 0.4), -0.6, 0.6), out = [];
    var up = (1 + ao) * Math.exp(-LF_KXA * dU), lo = (1 - ao) * Math.exp(-LF_KXA * dL), am = (up + lo) / 2;
    for (i = 0; i < 4; i++) out[i] = rad[i] / m * up / am;
    for (i = 0; i < 4; i++) out[4 + i] = rad[i] / m * lo / am;
    return out;
  };
  Simulator.prototype._localStep = function (dt) {
    var lf = this.lfd || (this.lfd = newLocal()), n = Math.max(this.n, 0), i, self = this;
    if (!lf.X) {   // 領域の I・Xe を今の炉全体の値と形から釣り合いで作る(新しい炉・古い保存)
      var s0 = this._localShape(), e0 = xeEq(n);
      lf.I = s0.map(function (v) { return self.iodine * v; });
      lf.X = s0.map(function (v) { return e0 > 1e-9 ? self.xenon * xeEq(n * v) / e0 : self.xenon; });
    }
    var sh = this._localShape();
    if (!lf.ind) lf.ind = sh.map(function (v) { return v * n; });
    for (i = 0; i < 8; i++) {
      var f = n * sh[i];
      lf.I[i] += LAMBDA_I * (f - lf.I[i]) * dt;
      lf.X[i] += ((GAMMA_XE * (LAMBDA_XE + XE_BURN_FULL) / (GAMMA_I + GAMMA_XE)) * f + (GAMMA_I * (LAMBDA_XE + XE_BURN_FULL) / (GAMMA_I + GAMMA_XE)) * lf.I[i]
                  - (LAMBDA_XE + XE_BURN_FULL * f) * lf.X[i]) * dt;
      lf.X[i] = clamp(lf.X[i], 0, 20); lf.I[i] = clamp(lf.I[i], 0, 20);
    }
    var a = 1 - Math.exp(-dt / LF_TAU);
    for (i = 0; i < 8; i++) lf.ind[i] += (sh[i] * n - lf.ind[i]) * a;
    var flux = this._fluxInd != null ? this._fluxInd : n;
    lf.act = lf.lar && flux >= LF_LAR_MIN && !this.azActive;
    if (lf.act) {
      var qv = [], mean = 0;
      for (i = 0; i < 4; i++) { qv[i] = lf.ind[i] + lf.ind[4 + i]; mean += qv[i] / 4; }
      for (i = 0; i < 4; i++) lf.trim[i] -= (qv[i] / mean - 1) * LF_LAR_GAIN * dt;
      var tm = (lf.trim[0] + lf.trim[1] + lf.trim[2] + lf.trim[3]) / 4;
      for (i = 0; i < 4; i++) lf.trim[i] = clamp(lf.trim[i] - tm, -LF_TRIM_MAX, LF_TRIM_MAX);
    }
    lf.lim = lf.trim.some(function (t) { return Math.abs(t) >= LF_TRIM_MAX - 1e-3; });
    this._alarm('LOCAL_HIGH', Math.max.apply(null, lf.ind) > LF_HIGH, '局所出力高');
  };
  Simulator.prototype.setLar = function (on) { if (!this.lfd) this.lfd = newLocal(); this.lfd.lar = !!on; this._event('LAR', on ? '局所自動 入' : '局所自動 切'); };
  Simulator.prototype._localState = function () {
    var lf = this.lfd; if (!lf || !lf.ind) return null;
    var ind = lf.ind, mean = ind.reduce(function (s, v) { return s + v; }, 0) / 8, ok = mean >= LF_SIG_MIN;
    var up = ind[0] + ind[1] + ind[2] + ind[3], lo = ind[4] + ind[5] + ind[6] + ind[7], rd = 0;
    for (var i = 0; i < 4; i++) rd = Math.max(rd, Math.abs((ind[i] + ind[4 + i]) / (2 * mean) - 1));
    return { ok: ok, pct: ind.map(function (v) { return v * 100; }), rel: ind.map(function (v) { return ok ? v / mean * 100 : null; }),
             radDev: ok ? rd * 100 : null, ao: ok ? (up - lo) / (up + lo) * 100 : null, maxPct: Math.max.apply(null, ind) * 100,
             xeU: lf.X ? (lf.X[0] + lf.X[1] + lf.X[2] + lf.X[3]) / 4 : null, xeL: lf.X ? (lf.X[4] + lf.X[5] + lf.X[6] + lf.X[7]) / 4 : null,
             lar: lf.lar, act: lf.act, lim: lf.lim, trim: lf.trim.map(function (t) { return t * 100; }) };
  };

  function newStartup(on, n) {
    return { on: !!on, c0: null, ref: null, points: [], pred: null, crit: false, critT: 0, critX: null, dev: false,
             hold: NukeInst && NukeInst.holdCreate ? NukeInst.holdCreate(n) : null };
  }
  // 全棒を同じ挿入 x にした時の総反応度 [pcm](今の Xe・温度・ボイドなどのまま)
  Simulator.prototype._rhoUniform = function (x) {
    var rb = this._reactivityBreakdown();
    return rb.totalPcm - rb.rodPcm + this._rodNetPcm(x) - rodStaticPcm(this.def, 0, 0);
  };
  Simulator.prototype._rodsMoving = function () {
    var self = this;
    return ROD_GROUPS.some(function (k) { return Math.abs(self.rodTargets[k] - self.rodGroups[k]) > 1e-6; });
  };
  // 物理起動の入/切
  Simulator.prototype.setStartupMode = function (on) {
    if (!this.su) this.su = newStartup(false, this.n);
    on = !!on; if (on === this.su.on) return;
    var c = newStartup(on, this.nis && NukeInst ? NukeInst.nisRead(this.nis).nRef : this.n);
    this.su = c;
    this._event('STARTUP_MODE', '物理起動 ' + (on ? '入' : '切'));
  };
  // 1/M の基準: 今の起動レンジの計数率を C0 にし、その時の ECP(臨界予測棒位置)を控える
  Simulator.prototype.startupRef = function () {
    var su = this.su; if (!su || !su.on || !this.nis || !NukeInst) return false;
    var nr = NukeInst.nisRead(this.nis), c0 = nr.ranges.SR.cps;
    if (!(c0 > 0) || nr.ranges.SR.ovr || !nr.ranges.SR.nTrusted) return false;
    var e = NukeInst.ecpSolve(this._rhoUniform.bind(this));
    su.c0 = c0; su.ref = { x: e.x, xEarly: e.xEarly, xLate: e.xLate, t: this.t };
    su.points = [{ x: this.rodX, cps: c0, invM: 1 }]; su.pred = null; su.crit = false; su.critT = 0; su.critX = null; su.dev = false;
    this._event('STARTUP_REF', '1/M 基準 C0=' + c0.toFixed(1) + ' cps');
    return true;
  };
  // 1/M の記録: 今の棒位置と計数率
  Simulator.prototype.startupRecord = function () {
    var su = this.su; if (!su || !su.on || !su.c0 || !this.nis || !NukeInst) return false;
    var nr = NukeInst.nisRead(this.nis), c = nr.ranges.SR.cps;
    if (!(c > 0) || nr.ranges.SR.ovr || !nr.ranges.SR.nTrusted) return false;
    su.points.push({ x: this.rodX, cps: c, invM: su.c0 / c });
    if (su.points.length > 40) su.points.shift();
    su.pred = NukeInst.invMFit(su.points);
    this._startupCheck(nr, 0);   // 記録した時に すぐ外挿を帯と比べる(次の刻みを待たない)
    return true;
  };
  // 制御棒の自動を入れてよいか(中性子束の指示 4% から)
  Simulator.prototype.autoPermit = function () {
    return !NukeInst || !this.nis || (this._fluxInd != null ? this._fluxInd : this.n) >= NukeInst.AUTO_PERMIT_N;
  };
  // ECP からのずれ: 早すぎる臨界・帯を越えて引いても未臨界・1/M の外挿が帯の外
  Simulator.prototype._startupCheck = function (nr, dt) {
    var su = this.su;
    if (!su.ref) { su.dev = false; return; }
    var x = this.rodX, r = nr.ranges.IR.rate;
    if (!su.crit) {
      if (!this._rodsMoving() && r > 1 / 600) { su.critT += dt; if (su.critT >= 60) { su.crit = true; su.critX = x; } } else su.critT = 0;
    }
    var R = su.ref, eps = 1e-6;
    var early = su.crit && R.xEarly != null && su.critX > R.xEarly + eps;
    var late = !su.crit && R.xLate != null && x < R.xLate - eps;
    var predBad = su.pred != null && ((R.xEarly != null && su.pred > R.xEarly + eps) || (R.xLate != null && su.pred < R.xLate - eps));
    su.dev = early || late || predBad;
  };

  // 画面に出す物理起動の状態(棒位置は挿入 cm)
  Simulator.prototype._startupState = function () {
    var su = this.su; if (!su) return null;
    var cm = function (x) { return x == null ? null : x * ROD_STROKE_CM; };
    var ecp = NukeInst && NukeInst.ecpSolve ? NukeInst.ecpCross(this._rhoUniform.bind(this), 0) : null;
    var live = null;
    if (su.c0 && this.nis && NukeInst) { var r = NukeInst.nisRead(this.nis).ranges.SR; if (r.cps > 0 && !r.ovr) live = su.c0 / r.cps; }
    var h = su.hold || {};
    return { on: su.on, c0: su.c0, ecpRefCm: su.ref ? cm(su.ref.x) : null, ecpNowCm: cm(ecp),
             bandCm: su.ref ? [cm(su.ref.xEarly), cm(su.ref.xLate)] : null,
             points: su.points.map(function (p) { return { xCm: p.x * ROD_STROKE_CM, cps: p.cps, invM: p.invM }; }),
             invM: live, rodCm: cm(this.rodX), predCm: cm(su.pred), crit: su.crit, critCm: cm(su.critX), dev: !!su.dev,
             hold: { active: !!h.active, level: h.level, stableT: h.stableT || 0, need: NukeInst ? NukeInst.HOLD_STABLE_S : 30 },
             autoOk: this.autoPermit() };
  };
  Simulator.prototype._coolantTarget = function () {
    // 炉心の入口: 分離器の飽和水に給水 (定格 165 ℃) が混ざった温度。定格で飽和より 16 ℃ 低い 270 ℃、給水が少なければ飽和に近い (2026-12-23)
    return rbmkSatTempC(this.drumPressureMPa) - 15.8 * clamp(this.thermalFrac / Math.max(this.flowFrac, 0.02), 0, 2.5);
  };

  Simulator.prototype._voidTarget = function () {
    if (this.subcool) return 0;
    var flow = Math.max(this.flowFrac, 0.06);
    var ratio = Math.max(this.thermalFrac, 0.001) / flow;
    var a = 0.40 * Math.pow(ratio, 0.55) * this.ic.saturationFactor;
    // 圧力が高いほど蒸気は圧縮される
    a *= clamp(this.def.drumPressureRatedMPa / Math.max(this.drumPressureMPa || this.def.drumPressureRatedMPa, 1), 0.7, 1.4);
    if (this.ext && this.ext.eccsFrac > 0) a *= clamp(1 - this.ext.eccsFrac * 2.5, 0.2, 1);
    return clamp(a, 0, 0.92);
  };

  Simulator.prototype._rodNetPcm = function (x) {
    var d = this.def;
    return rodStaticPcm(d, x, x);
  };

  Simulator.prototype._reactivityBreakdown = function () {
    var d = this.def;
    var g = this.rodGroups, ge = this.rodGroupsEff;
    var rod = g && ge
      ? ROD_WEIGHTS.C * rodStaticPcm(d, ge.C, g.C) + ROD_WEIGHTS.A * rodStaticPcm(d, ge.A, g.A) + ROD_WEIGHTS.B * rodStaticPcm(d, ge.B, g.B)
      : rodStaticPcm(d, this.rodXeff, this.rodX);
    rod -= rodStaticPcm(d, 0, 0);   // 全引抜を 0 として示す
    var x0 = this.azX0, tip = 0;
    if (x0 && g && d.tipScramPcm) for (var gi = 0; gi < ROD_GROUPS.length; gi++) tip += d.tipScramPcm * ROD_WEIGHTS[ROD_GROUPS[gi]] * tipScramFrac(x0[ROD_GROUPS[gi]], g[ROD_GROUPS[gi]]);
    var voidR = d.voidCoeffPcm * (this.voidFrac - 0.40);
    var fuel = d.fuelTempCoeffPcmPerK * (this.fuelTempC - d.fuelRatedC);
    var cool = d.coolantTempCoeffPcmPerK * (this.coolantTempC - d.coolantRatedC);
    var xe = d.xenonWorthPcm * this.xenon;
    var sm = d.samariumWorthPcm * this.samarium;
    var burn = (this.ext && this.ext.burnupPcm) || 0;
    var total = rod + tip + voidR + fuel + cool + xe + sm + burn + this.reactivityOffsetPcm;
    return { rodPcm: rod, graphiteTipPcm: tip, voidPcm: voidR, fuelTempPcm: fuel,
             coolantTempPcm: cool, xenonPcm: xe, samariumPcm: sm, burnupPcm: burn,
             offsetPcm: this.reactivityOffsetPcm, totalPcm: total };
  };

  // ORM: 運転反応度余裕 — 挿入されている制御棒の等価本数
  Simulator.prototype.orm = function () {
    // 等価棒本数: 挿入割合 (S字曲線) × 換算スケール。定格 (挿入0.60) で約19本、低出力IC (0.30) で約6.5本。
    var ge = this.rodGroupsEff;
    var eff = ge ? (ROD_WEIGHTS.C * smoothstep(ge.C) + ROD_WEIGHTS.A * smoothstep(ge.A) + ROD_WEIGHTS.B * smoothstep(ge.B)) : smoothstep(this.rodXeff);
    return eff * this.def.ormScaleRods;
  };

  // 現在選択中の棒群・速度に対する微分棒価値 [pcm/cm] と次の 1 ステップ操作での予測反応度変化 [pcm]
  // 既存の棒価値曲線 (rodWorthFrac + graphiteTipFrac) を直接評価して算出する。
  Simulator.prototype.rodWorthInfo = function (group, speed) {
    var grp = (group && (group === 'ALL' || ROD_WEIGHTS[group])) ? group : (this.rodGroup || 'ALL');
    var spd = (speed && ROD_SPEEDS[speed]) ? speed : (this.rodSpeed || 'med');
    var step = ROD_SPEEDS[spd].step;
    var keys = grp === 'ALL' ? ROD_GROUPS : [grp];
    var eps = 1e-4;
    var dPcmPerCm = 0, predOut = 0, predIn = 0, posSum = 0, wSum = 0;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], w = ROD_WEIGHTS[k], x = this.rodGroups ? this.rodGroups[k] : this.rodX;
      var xLo = Math.max(0, x - eps), xHi = Math.min(1, x + eps);
      var span = Math.max(xHi - xLo, 1e-6);
      // 引抜方向 (-x) 1 cm あたりの反応度変化 [pcm/cm]
      dPcmPerCm += w * (this._rodNetPcm(xLo) - this._rodNetPcm(xHi)) / (span * ROD_STROKE_CM);
      predOut += w * (this._rodNetPcm(clamp(x - step, 0, 1)) - this._rodNetPcm(x));
      predIn += w * (this._rodNetPcm(clamp(x + step, 0, 1)) - this._rodNetPcm(x));
      posSum += w * x; wSum += w;
    }
    return {
      group: grp,
      speed: spd,
      groupPosFrac: wSum > 0 ? posSum / wSum : this.rodX,
      groupPosCm: (wSum > 0 ? posSum / wSum : this.rodX) * ROD_STROKE_CM,
      stepCm: step * ROD_STROKE_CM,
      diffWorthPcmPerCm: dPcmPerCm,
      predWithdrawPcm: predOut,
      predInsertPcm: predIn
    };
  };

  // ---- 操作API ----
  Simulator.prototype.setRodGroup = function (grp) {   // 選んだ群だけが動く。切り替えると動いている棒は止まる(2026-12-08 ユーザーの指示)
    if (!(grp === 'ALL' || ROD_WEIGHTS[grp])) return;
    if (grp !== this.rodGroup && !this.azActive) this.holdRods();
    this.rodGroup = grp;
  };
  Simulator.prototype.setRodSpeed = function (spd) {
    if (ROD_SPEEDS[spd]) this.rodSpeed = spd;
  };
  Simulator.prototype.commandRods = function (target, group) { // 0..1 へ移動(group 省略時は全棒で従来互換)
    if (this.azActive) return;
    var t = clamp(target, 0, 1);
    var grp = group || 'ALL';
    if (grp === 'ALL') {
      ROD_GROUPS.forEach(function (k) { this.rodTargets[k] = t; }, this);
    } else if (ROD_WEIGHTS[grp]) {
      this.rodTargets[grp] = t;
    }
    this._applyRodBlock();
  };
  // 引抜阻止の間は、棒の目標を今の位置より引抜側へ置かない(挿入・保持はいつでもできる)
  Simulator.prototype._applyRodBlock = function () {
    if (this.rodBlock && !this.azActive) {
      ROD_GROUPS.forEach(function (k) { if (this.rodTargets[k] < this.rodGroups[k]) this.rodTargets[k] = this.rodGroups[k]; }, this);
    }
    this.rodTarget = ROD_WEIGHTS.C * this.rodTargets.C + ROD_WEIGHTS.A * this.rodTargets.A + ROD_WEIGHTS.B * this.rodTargets.B;
  };
  Simulator.prototype.moveRods = function (delta, group) {
    if (this.azActive) return;
    var grp = group || 'ALL';
    if (grp === 'ALL') {
      ROD_GROUPS.forEach(function (k) { this.rodTargets[k] = clamp(this.rodTargets[k] + delta, 0, 1); }, this);
    } else if (ROD_WEIGHTS[grp]) {
      this.rodTargets[grp] = clamp(this.rodTargets[grp] + delta, 0, 1);
    }
    this._applyRodBlock();
  };
  // 現在選択中の棒群・速度で 1 ステップ引抜 (dir=-1) または挿入 (dir=+1)
  Simulator.prototype.stepRods = function (dir, group, speed) {
    if (this.azActive) return;
    var grp = group || this.rodGroup || 'ALL';
    var spd = (speed && ROD_SPEEDS[speed]) ? speed : (this.rodSpeed || 'med');
    var step = ROD_SPEEDS[spd].step * (dir < 0 ? -1 : 1);
    var keys = grp === 'ALL' ? ROD_GROUPS : (ROD_WEIGHTS[grp] ? [grp] : ROD_GROUPS);
    keys.forEach(function (k) {
      var cur = this.rodGroups[k], tgt = this.rodTargets[k];
      var base = ((step < 0 && tgt < cur) || (step > 0 && tgt > cur)) ? tgt : cur;
      this.rodTargets[k] = clamp(base + step, 0, 1);
    }, this);
    this._applyRodBlock();
  };
  Simulator.prototype.holdRods = function () {
    ROD_GROUPS.forEach(function (k) { this.rodTargets[k] = this.rodGroups[k]; }, this);
    this.rodTarget = this.rodX;
  };
  // 群の切替スイッチ(公開ブランチの名前を残す。0=全棒・1=A群・2=B群、'C'/'A'/'B'/'ALL' も可)。切り替えると動いている棒は止まる
  Simulator.prototype.selectRodGroup = function (i) {
    var g = i === 1 ? 'A' : i === 2 ? 'B' : i === 3 ? 'C' : (typeof i === 'string' ? i : 'ALL');
    this.setRodGroup(g);
  };
  // 起動レンジの計数時間 [s](1 / 10 / 100)
  Simulator.prototype.setCountTime = function (sec) { if (this.nis && NukeInst) NukeInst.nisSetCountTime(this.nis, sec); };
  Simulator.prototype.setPumpsRunning = function (count) {
    // 弁の開度で流れが絞られたポンプは 1 台に満たない分として数える(rbmk-bop.js の弁の動き)。台数の表示・記録は丸めて出す
    this.pumpsCommanded = clamp(count, 0, this.def.pumpsTotal);
  };
  // 主循環の流量を「定格の 1 台分」を単位にした数で与える(台数と流量が比例しない分。null で台数のまま)
  Simulator.prototype.setPumpFlowEquiv = function (v) { this.pumpFlowEquiv = v == null ? null : clamp(v, 0, this.def.pumpsTotal * 1.5); };
  Simulator.prototype.setTurbineValve = function (v) { this.turbineValve = clamp(v, 0, this.ext ? this.ext.turbineValveMax : 1); };   // 起動弁を選んでいる間は起動弁の全開(0.12)まで
  Simulator.prototype.setGridDemandMW = function (mw) { this.gridDemandMW = Math.max(0, mw); };
  Simulator.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  // ---- 故障注入API (DESIGN-trouble.md §1) ----
  // faultState は faultList から再計算する (解除時に正しく戻るため)。
  // センサ故障だけはドリフト蓄積等の実行時状態を持つため sensorState で別管理する。
  Simulator.prototype._recomputeFaults = function () {
    var f = { pumpDegradation: 0, pumpsTripped: 0, turbineValveStuck: null, feedValveStuck: null,
              feedCapacity: 1, rodStuckMaxInsertion: null, rodDriveFailure: false,
              steamLeakFrac: 0, coolantLeakRate: 0, powerLoss: false, mcpDegrade: 0, mcpVib: 0 };
    this.faultList.forEach(function (e) {
      switch (e.type) {
        case 'pump.degrade': f.pumpDegradation = Math.max(f.pumpDegradation, clamp(e.value || 0, 0, 1)); break;
        case 'pump.trip': f.pumpsTripped = Math.max(f.pumpsTripped, Math.round(e.value || 0)); break;
        case 'valve.turbineStuck': f.turbineValveStuck = clamp(e.value, 0, 1); break;
        case 'valve.feedStuck': f.feedValveStuck = clamp(e.value, 0, 1); break;
        case 'feed.capacity': f.feedCapacity = Math.min(f.feedCapacity, clamp(e.value, 0, 1)); break;
        case 'rod.stuck': f.rodStuckMaxInsertion = (f.rodStuckMaxInsertion == null) ? clamp(e.value, 0, 1) : Math.min(f.rodStuckMaxInsertion, clamp(e.value, 0, 1)); break;
        case 'rod.driveFailure': f.rodDriveFailure = true; break;
        case 'leak.steam': f.steamLeakFrac = Math.min(0.6, f.steamLeakFrac + (e.value || 0)); break;
        case 'leak.coolant': f.coolantLeakRate += (e.value || 0); break;
        case 'power.loss': f.powerLoss = true; break;
        case 'mcp.vib': f.mcpVib = Math.max(f.mcpVib, clamp(e.value || 0, 0, 20)); break;   // 主循環ポンプの振動の上乗せ [mm/s]
        case 'mcp.degrade': f.mcpDegrade = Math.max(f.mcpDegrade, clamp(e.value || 0, 0, 1)); break;   // 1 台の主循環ポンプの流量低下 (どの 1 台かは rbmk-bop.js が決める)
      }
    });
    if (f.powerLoss) { f.pumpsTripped = this.def.pumpsTotal; f.feedCapacity = 0; }
    this.faultState = f;
  };
  Simulator.prototype._channelTrueValue = function (channel) {
    switch (channel) {
      case 'pressure': return this.drumPressureMPa;
      case 'level': return this.drumLevel + this.swell;
      case 'flow': return this.flowFrac;
      case 'power': return this.n;
      case 'fuelTemp': return this.fuelTempC;
      case 'coolantTemp': return this.coolantTempC;
    }
    return 0;
  };
  Simulator.prototype._indicated = function (channel, trueVal) {
    var s = this.sensorState[channel];
    if (!s) return trueVal;
    var iv = this._indRaw(s, trueVal);
    return channel === 'power' || channel === 'flow' || channel === 'pressure' ? Math.max(0, iv) : iv;   // 出力・流量・圧力の計器は 0 より下を示さない
  };
  Simulator.prototype._indRaw = function (s, trueVal) {
    if (s.mode === 'drift' || s.mode === 'bias') return trueVal + s.offset;
    if (s.mode === 'freeze') return s.frozenValue;
    if (s.mode === 'noise') return trueVal + s.noiseAmp * (Math.sin(this.t * 7.3 + s.phase) * 0.6 + Math.sin(this.t * 13.7 + s.phase * 2.7) * 0.4);
    return trueVal;
  };
  // spec: {type, value, channel, mode, id} — value は型ごとの主パラメータ
  // (劣化率/台数/固着位置/能力係数/挿入上限/漏れ率/ドリフト率/バイアス量/ノイズ振幅)
  Simulator.prototype.injectFault = function (spec) {
    if (!spec || !spec.type) throw new Error('injectFault: type required');
    var id = spec.id || ('F' + (++this._faultSeq));
    var entry = { id: id, type: spec.type, value: (spec.value != null ? spec.value : null),
                  channel: spec.channel || null, mode: spec.mode || null, tInjected: this.t };
    this.faultList.push(entry);
    if (spec.type === 'sensor') {
      var ch = spec.channel;
      this.sensorState[ch] = { mode: spec.mode || 'bias', offset: (spec.mode === 'bias' ? (spec.value || 0) : 0),
        rate: (spec.mode === 'drift' ? (spec.value || 0) : 0),
        frozenValue: this._channelTrueValue(ch), noiseAmp: (spec.mode === 'noise' ? (spec.value || 0) : 0),
        phase: (this._faultSeq * 1.37) % 6.28 };
    }
    this._recomputeFaults();
    if (spec.type === 'power.loss') this.tripTurbine();
    if (spec.type === 'nis' && this.nis && NukeInst) NukeInst.nisFault(this.nis, spec.channel, spec.mode || 'fail_low', spec.value);
    this._event('FAULT_INJECT', '故障注入: ' + spec.type + ' (' + id + ')');
    return id;
  };
  Simulator.prototype.setFaultValue = function (id, value) { // 進行ランプ用
    for (var i = 0; i < this.faultList.length; i++) {
      if (this.faultList[i].id === id) {
        this.faultList[i].value = value;
        var e = this.faultList[i];
        if (e.type === 'nis' && this.nis && NukeInst && e.mode === 'gain') NukeInst.nisFault(this.nis, e.channel, 'gain', value);
        if (e.type === 'sensor' && this.sensorState[e.channel]) {
          var s = this.sensorState[e.channel];
          if (s.mode === 'drift') s.rate = value; else if (s.mode === 'bias') s.offset = value; else if (s.mode === 'noise') s.noiseAmp = value;
        }
        this._recomputeFaults();
        return true;
      }
    }
    return false;
  };
  Simulator.prototype.clearFault = function (id) {
    var removed = null;
    this.faultList = this.faultList.filter(function (e) { if (e.id === id) { removed = e; return false; } return true; });
    if (removed) {
      if (removed.type === 'sensor') delete this.sensorState[removed.channel];
      if (removed.type === 'nis' && this.nis && NukeInst) NukeInst.nisFault(this.nis, removed.channel, 'ok');
      this._recomputeFaults();
      this._event('FAULT_CLEAR', '故障解除: ' + removed.type + ' (' + id + ')');
    }
    return !!removed;
  };
  Simulator.prototype.clearFaultByType = function (type) {
    var ids = this.faultList.filter(function (e) { return e.type === type; }).map(function (e) { return e.id; });
    var self = this; ids.forEach(function (id) { self.clearFault(id); });
    return ids.length;
  };
  Simulator.prototype.clearAllFaults = function () {
    var self = this;
    this.faultList.slice().forEach(function (e) { self.clearFault(e.id); });
  };
  Simulator.prototype.getFaults = function () { // 教官/デブリーフ用 (訓練中の盤面には出さない)
    return this.faultList.map(function (e) { return { id: e.id, type: e.type, value: e.value, channel: e.channel, mode: e.mode, tInjected: e.tInjected }; });
  };
  Simulator.prototype.setFeedbackEnabled = function (on) { this.feedbackEnabled = !!on; };   // 検証用 (PWR版と同名)
  Simulator.prototype.az5 = function () {
    if (!this.azActive) this._event('AZ5', 'AZ-5 手動操作: 全制御棒挿入を開始');
    this.azActive = true; this.scramLatched = true;
    // 原子炉トリップ (AZ) にはタービントリップが連動する (止め弁閉 → BOP 側で発電機遮断器も開放)。
    // 連動が無いと、停止した炉から分離器の保有蒸気だけで発電機が回り続ける非物理な状態になる (2026-12-09 物理改善 第1段)
    this.tripTurbine();
  };
  // АЗ-1 (出力を 60% Nном まで下げる): 出力の目標を 2 %/秒 (終わりの方はゆっくり。推定) で 60% まで下げ、実際の出力がそれより高い間だけ全群を挿入する。
  // 前は 60% を切るまで AZ の速さで入れ続け、遅れて減る分で 40% 以下まで沈み、手動ではそのまま止まっていた (2026-12-28)。
  // 主循環ポンプの停止・流量低下 (rbmk-bop.js) から入る。出典: チェルノブイリ原子力発電所 運転規程 (КМПЦ) p.54-55
  Simulator.prototype.az1 = function (why) {
    if (this.azActive || this.az1Active) return;
    if (this.n <= 0.6) { this._event('AZ1', 'AZ-1 (' + why + '): 出力 60% 以下のため棒は動かさない'); return; }
    this.az1Active = true; this.az1Ref = this.n; this.autoReq = true;   // 下げた後は自動調整器が 60% を保つ (盤が制御棒を自動に入れる)
    this._event('AZ1', 'AZ-1 (' + why + '): 出力を 60% まで下げる');
  };
  Simulator.prototype.resetAZ = function () {
    // 復帰できるのは AZ 作動中で、出力が 2% 未満に下がり、炉心が損傷していない時だけ (盤の復帰ボタンと同じ条件。マルチのゲスト経由も含めここで止める)
    if (!this.azActive || this.n >= 0.02 || this.damaged) return false;
    this.azActive = false; this.scramLatched = false;
    this.holdRods();
    this._event('AZ_RESET', 'AZ リセット');
    return true;
  };
  Simulator.prototype.tripTurbine = function () {
    if (!this.turbineTripped) {
      this.turbineTripped = true; this._event('TURBINE_TRIP', 'タービントリップ');
      // RBMK の保護: タービン発電機 2 台とも停止 → AZ (出力 10% 超。インターロック 65-01 の「自動 AZ」を除外すると働かない)
      if (this.ext && this.ext.autoScram && !this.azActive && this.n > 0.10) { this._event('AUTO_AZ', 'TG 2 台 停止による自動AZ (スクラム)'); this.az5(); }
    }
  };
  Simulator.prototype.resetTurbine = function () {
    if (this.azActive) return false;
    this.turbineTripped = false;
    this._event('TG_RESET', 'TG復帰');
    return true;
  };

  Simulator.prototype._event = function (type, msg) {
    this.events.push({ t: this.t, type: type, msg: msg });
    if (this.events.length > 500) this.events.shift();
  };
  Simulator.prototype._alarm = function (id, active, msg) {
    var has = this.alarms.some(function (a) { return a.id === id; });
    if (active && !has) { this.alarms.push({ id: id, msg: msg, since: this.t }); this._event('ALARM', msg); }
    if (!active && has) this.alarms = this.alarms.filter(function (a) { return a.id !== id; });
  };

  // ---- 1サブステップ ----
  Simulator.prototype._substep = function (dt) {
    var d = this.def;
    this.t += dt;
    if (this.exploded) { // 爆発後は崩壊熱のみ
      this.n = Math.max(this.n * Math.exp(-dt / 20), this.decayHeatFrac);
    }

    // センサ故障: ドリフトの蓄積
    for (var sch in this.sensorState) {
      var ss = this.sensorState[sch];
      if (ss.mode === 'drift') ss.offset += ss.rate * dt;
    }

    // 制御棒の移動 (AZ時は全挿入へ azInsertionSeconds で、手動時は 3 段速度 slow/med/fast で群ごとに移動)
    var spDef = ROD_SPEEDS[this.rodSpeed] || ROD_SPEEDS.med;
    if (this.az1Active) { if (this.az1Ref == null) this.az1Ref = this.n; this.az1Ref = Math.max(0.6, this.az1Ref - clamp((this.az1Ref - 0.59) * 0.15, 0.001, 0.02) * dt); }
    if (this.az1Active && (this.azActive || (this.az1Ref <= 0.6 && this.n <= 0.605))) {
      this.az1Active = false;
      if (!this.azActive) { this.holdRods(); this._event('AZ1_END', 'AZ-1 完了: 出力 ' + Math.round(this.n * 100) + '%'); }
    }
    var azIns = this.azActive || this.az1Active;
    if (azIns) { if (!this.azX0) this.azX0 = { C: this.rodGroups.C, A: this.rodGroups.A, B: this.rodGroups.B }; } else this.azX0 = null;   // 一度に入れ始めた位置 (黒鉛先端の効果)
    var speed = azIns ? (1 / d.azInsertionSeconds) * (this.azActive ? 1 : clamp((this.n - this.az1Ref) * 5, 0, 1)) : spDef.rate; // 割合/秒
    var lagAlpha = 1 - Math.exp(-dt / d.boronLagTau);
    var rxSum = 0, rxeSum = 0, rtSum = 0;
    for (var ri = 0; ri < ROD_GROUPS.length; ri++) {
      var rk = ROD_GROUPS[ri], rw = ROD_WEIGHTS[rk];
      var cur = this.rodGroups[rk];
      var goal = azIns ? 1 : (this.faultState.rodDriveFailure ? cur : this.rodTargets[rk]);
      var dx = clamp(goal - cur, -speed * dt, speed * dt);
      var nxt = clamp(cur + dx, 0, 1);
      if (this.faultState.rodStuckMaxInsertion != null)
        nxt = Math.min(nxt, this.faultState.rodStuckMaxInsertion);
      this.rodGroups[rk] = nxt;
      // ホウ素の有効位置は遅れて追随する
      this.rodGroupsEff[rk] = clamp(this.rodGroupsEff[rk] + (nxt - this.rodGroupsEff[rk]) * lagAlpha, 0, 1);
      rxSum += rw * nxt; rxeSum += rw * this.rodGroupsEff[rk]; rtSum += rw * this.rodTargets[rk];
    }
    this.rodX = clamp(rxSum, 0, 1);
    this.rodXeff = clamp(rxeSum, 0, 1);
    this.rodTarget = clamp(rtSum, 0, 1);

    // ポンプ: 指令台数へ向けて回転数が一次遅れで変化 (停止時はコーストダウン)
    // 流量で数えた台数(rbmk-bop.js がポンプの特性と配管の抵抗から出す。無ければ台数のまま)
    var pumpBase = this.pumpFlowEquiv != null ? this.pumpFlowEquiv : this.pumpsCommanded;
    var pumpTarget = Math.max(0, pumpBase - (this.pumpTripByBop ? 0 : this.faultState.pumpsTripped)) / d.pumpsRatedRunning;   // 1号機の盤 (rbmk-bop.js) があればポンプの遮断器で止める
    pumpTarget *= (1 - this.faultState.pumpDegradation);
    // 上昇側: 起動音のピッチ実測 (rbmk-bop.js の PITCH_RUNUP、約 4.3 秒で定格回転) にほぼ一致する時定数。
    // 停止側: フライホイール付き主循環ポンプのコーストダウン (意図的に長い выбег)。
    // rbmk-bop.js が台ごとの回転から流量を出している時は、その値にすぐ付いて行く。
    var tauPump = this.pumpFlowEquiv != null ? 0.5 : pumpTarget < this.pumpSpeedFrac ? 12 : 1.6;
    this.pumpSpeedFrac += (pumpTarget - this.pumpSpeedFrac) * (1 - Math.exp(-dt / tauPump));
    this.flowFrac = Math.max(this.pumpSpeedFrac, 0.02);

    // 反応度と炉動特性 (6群一点炉)
    var rb = this._reactivityBreakdown();
    var rho = rb.totalPcm * 1e-5; // Δk/k
    var srcRbmk = this.ic.cold ? COLD_SOURCE : 0; // 冷態停止からの起動用中性子源
    if (!this.exploded) {
      var dn = ((rho - d.beta) / d.generationTime) * this.n + srcRbmk;
      for (var i = 0; i < 6; i++) dn += BETA_GROUPS[i].lambda * this.C[i];
      this.n += dn * dt;
      for (var j = 0; j < 6; j++) {
        var g = BETA_GROUPS[j];
        this.C[j] += ((g.beta / d.generationTime) * this.n - g.lambda * this.C[j]) * dt;
      }
      if (this.n < 1e-9) this.n = 1e-9;
      if (this.n > 60) { this.n = 60; this._coreDamage('出力が計測範囲を超えて暴走'); }
    }
    this.maxPowerFrac = Math.max(this.maxPowerFrac, this.n);

    // 熱出力: 燃料→冷却材の伝熱遅れ + 崩壊熱 (ANS-5.1 の群在庫モデル。上部の DECAY_GROUPS を参照)
    if (!this.decayGroups) this.decayGroups = DECAY_GROUPS.map(function (g) { return g.a * this.n; }, this); // 旧セーブ互換
    var dhSum = 0;
    for (var dgi = 0; dgi < DECAY_GROUPS.length; dgi++) {
      var dg = DECAY_GROUPS[dgi];
      this.decayGroups[dgi] += dg.lambda * (dg.a * this.n - this.decayGroups[dgi]) * dt;
      dhSum += this.decayGroups[dgi];
    }
    this.decayHeatFrac = dhSum;
    var thermalTarget = Math.max(this.n, this.decayHeatFrac);
    this.thermalFrac += (thermalTarget - this.thermalFrac) * (1 - Math.exp(-dt / 5));

    // 熱水力
    var tSatDrum = rbmkSatTempC(this.drumPressureMPa);
    var ext0 = this.ext, sdcCool = ext0.sdcFrac > 0 ? ext0.sdcFrac : 0;
    // ECCS の冷たい水 (30 ℃) を飽和まで温めるのに使う熱。その分だけ蒸気が湧かず、圧力が下がる (2026-12-23)
    var eccsCool = ext0.eccsFrac > 0 ? ext0.eccsFrac * clamp(this.coolantTempC - 30, 0, 300) * 4.4 / 2070 : 0;
    var heatNet = this.thermalFrac - sdcCool - eccsCool;   // 保有水への正味の入熱 (定格熱出力比)
    if (this.subcool && this.coolantTempC >= tSatDrum - 0.5 && heatNet > 0) this.subcool = false;   // 沸騰開始
    else if (!this.subcool && this.drumPressureMPa <= 0.12 && (sdcCool > 0 || eccsCool > 0) && heatNet < 0) this.subcool = true;   // 減圧後、停止時冷却で未飽和へ
    var subcooledCold = this.subcool;
    var voidTau = 3.0;
    var prevVoid = this.voidFrac;
    this.voidFrac += (this._voidTarget() - this.voidFrac) * (1 - Math.exp(-dt / voidTau));
    this.swell = clamp((this.voidFrac - prevVoid) * 8, -0.4, 0.4) * 0.7 + this.swell * 0.3;

    var ext = this.ext;
    // 限界出力 (バーンアウト): 最大出力チャネル 定格運転 2.8 MW (GRS-121 表 1-3、設計 3.0 MW)、限界出力は流量 29.4 t/h で
    // 3.0 MW × 最小余裕 1.04 = 3.12 MW (ソ連報告の炉の特性表)。流量への依存は (G/G0)^0.4 (RBMK の限界出力の式の形からの推定)。
    // 余裕 (CPR) が 1 を割ると被覆が乾き、燃料温度が上がる (上げ幅は推定)
    var dryAdd = 0;
    if (d.id === 'rbmk1000') {
      var nMax = 2.8 * Math.max(this.thermalFrac, 0), nCr = 3.12 * Math.pow(Math.max(this.flowFrac, 0.02), 0.4);
      this.cpr = nMax > 0.05 ? nCr / nMax : 9.99;
      if (this.cpr < 1) dryAdd = Math.min(1500, 3000 * (1 - this.cpr));
      if (this.cpr < 1.05 && !this._cprWarn) { this._cprWarn = true; this._event('CPR_LOW', '限界出力までの余裕が小さい (最大チャネル ' + nMax.toFixed(2) + ' MW / 限界 ' + nCr.toFixed(2) + ' MW)'); }
      else if (this.cpr > 1.1) this._cprWarn = false;
      if (this.cpr < 1 && !this._cprDry) { this._cprDry = true; this._event('DRYOUT', '限界出力を超えた: 燃料被覆の乾き (バーンアウト)'); }
      else if (this.cpr > 1.02) this._cprDry = false;
    }
    var fuelTarget = this.coolantTempC + (d.fuelRatedC - d.coolantRatedC + ext.fuelTempAdd) * this.thermalFrac;
    this.fuelTempC += (fuelTarget - this.fuelTempC) * (1 - Math.exp(-dt / 6));
    // 乾いたのは最大出力のチャネルだけなので、炉全体の燃料温度(反応度)には入れず、保護と損傷の判定にだけ使う
    this.dryAddC = (this.dryAddC || 0) + (dryAdd - (this.dryAddC || 0)) * (1 - Math.exp(-dt / 6));
    if (subcooledCold) {
      // 冷態サブクール域: 沸騰開始までは保有水を顕熱昇温する (熱容量 ≈ 900 MJ/K)
      this.coolantTempC = Math.min(tSatDrum, this.coolantTempC + (this.thermalFrac * d.ratedThermalMW / 900) * dt);
    } else if (this.ic.cold && this.drumPressureMPa < 6.0) {
      // 昇圧過程: 冷却材温度は飽和温度に沿って上昇する
      var cTarget = Math.min(tSatDrum, this._coolantTarget());
      this.coolantTempC += (cTarget - this.coolantTempC) * (1 - Math.exp(-dt / 20));
    } else {
      this.coolantTempC += (this._coolantTarget() - this.coolantTempC) * (1 - Math.exp(-dt / 20));
    }
    if (!subcooledCold) this.coolantTempC = Math.min(this.coolantTempC, tSatDrum);   // 減圧すると保有水はその圧力の飽和温度まで下がる
    if (ext.eccsFrac > 0) this.coolantTempC -= ext.eccsFrac * (this.coolantTempC - 30) * 0.08 * dt;
    if (ext.sdcFrac > 0 && subcooledCold) this.coolantTempC = Math.max(30, this.coolantTempC - ext.sdcFrac * d.ratedThermalMW / 900 * dt);

    // 気水分離器: 圧力 (蒸気発生 - 蒸気消費) と水位 (給水 - 蒸気)
    var steamGen = subcooledCold ? 0 : Math.max(0, this.thermalFrac - eccsCool); // 定格比
    var tvEff = (this.faultState.turbineValveStuck != null) ? this.faultState.turbineValveStuck : this.turbineValve;
    tvEff = Math.min(tvEff, ext.turbineValveMax);
    this.turbineValveEff = tvEff;
    this.svPos = go(this.svPos, this.turbineTripped ? 0 : 1, 4, 0.3, dt);            // 主蒸気止め弁: トリップで約 0.3 秒で閉じ、復帰で約 4 秒かけて開く
    this.govF = go(this.govF, ext.genOnline === false ? 0.08 : 1, 3, 1, dt);        // 遮断器が開くと調速機が約 1 秒で蒸気を絞る
    var steamUse = (1 - this.svPos) * (this.ic.cold && this.drumPressureMPa < 0.5 ? 0 : 0.02 * clamp(this.drumPressureMPa / d.drumPressureRatedMPa, 0.1, 1))   // 所内の蒸気使用は圧力に比例 (低圧では少なく、崩壊熱で昇圧できる 2026-12-16)
      + this.svPos * tvEff * clamp(this.drumPressureMPa / d.drumPressureRatedMPa, 0, 1.3) * this.govF;
    var dumpCap = ext.dumpCap != null ? ext.dumpCap : 0.6;   // ダンプの容量(定格蒸気比)。1号機は原作どおり 30%
    var bypass = ext.dumpManual != null ? ext.dumpManual * dumpCap
      : clamp((this.drumPressureMPa - this.pressureSetMPa) * 0.8, 0, dumpCap)
      + (this.turbineTripped && this.drumPressureMPa > d.drumPressureRatedMPa * 1.02 ? 0.35 : 0); // 圧力調整用バイパス/ダンプ
    this.dumpPos = go(this.dumpPos, ext.dumpAvail ? bypass : 0, 3 / dumpCap, 5 / dumpCap, dt);   // ダンプ弁: 全開まで約 3 秒、全閉まで約 5 秒
    bypass = this.dumpPos * clamp(this.drumPressureMPa / d.drumPressureRatedMPa, 0, 1.2);   // 弁を通る量は蒸気の圧力に比例する
    this.dumpFrac = bypass;
    if (ext.sdcFrac > 0 && !subcooledCold) steamUse += ext.sdcFrac;
    var relief = this.drumPressureMPa > 7.6 ? (this.drumPressureMPa - 7.6) * 1.5 : 0;
    this.reliefFrac = relief;
    this.steamUseFrac = steamUse;
    var leakP = clamp((this.drumPressureMPa - 0.1013) / (d.drumPressureRatedMPa - 0.1013), 0, 1.3), stLeak = (this.faultState.steamLeakFrac + 30 * this.faultState.coolantLeakRate * clamp((-0.8 - this.drumLevel) / 0.3, 0, 1)) * leakP;   // 水面が破れ口まで下がると、水でなく蒸気が出て減圧が速まる
      // 漏れる蒸気も圧力に比例
    // 飽和より冷えた水からは蒸気が出ない。大気圧まで下がったら、出て行く蒸気は湧いた分だけ (2026-12-23 前は 100 ℃ を下回ってもダンプへ流れ続け、水が増えていた)
    if (subcooledCold) { steamUse = 0; bypass = 0; stLeak = 0; }
    else if (this.drumPressureMPa <= 0.1015 && steamUse + bypass + stLeak > steamGen) { var kOut = steamGen / (steamUse + bypass + stLeak); steamUse *= kOut; bypass *= kOut; stLeak *= kOut; }
    this.dumpFrac = bypass; this.steamUseFrac = steamUse; this.steamLeakNow = stLeak;
    var drn = subcooledCold ? 0 : (ext.drnFrac || 0) * leakP;   // 開いた主蒸気管ドレン弁から抜ける蒸気 (復水器へは戻らない)
    this.drumPressureMPa += (steamGen - steamUse - bypass - relief - stLeak - drn) * dt * 0.012;
    this.drumPressureMPa = clamp(this.drumPressureMPa, 0.1, 9.5);

    if (this.feedAuto) {
      // 給水自動: 蒸気量フィードフォワード + 水位トリム (水位は指示値で動く)
      var levelErr = ext.levelSet - this._indicated('level', this.drumLevel + this.swell);
      var ff = ext.feedOneElement ? 0 : steamGen / (1.25 * clamp(this.drumPressureMPa / 5, 0.3, 1.2));
      this.feedValve = go(this.feedValve, clamp(ff + levelErr * (ext.feedOneElement ? 1.6 : 0.8), 0, 1), 6, 6, dt);   // 給水調節弁は全閉から全開まで約 6 秒
    }
    if (this.feedValve > ext.feedValveMax) this.feedValve = Math.max(ext.feedValveMax, this.feedValve - dt / 6);
    if (this.faultState.feedValveStuck != null) this.feedValve = this.faultState.feedValveStuck;
    // 給水ポンプの能力 (ext.feedCap) は流量の上限。前は弁の流量に掛けていたので、ポンプ 1 台・起動弁では 12% の蒸気に追いつけず、
    // 分離器の水位が -120 mm (下限) まで下がっていた(保護が無かったので気づかれなかった。2026-12-15 水位の保護を入れて分かった)
    this.feedFlowFrac = Math.min(this.feedValve * 1.25 * clamp(this.drumPressureMPa / 5, 0.3, 1.2), ext.feedCap) * this.faultState.feedCapacity;
    this.drumLevel += (this.feedFlowFrac + ext.eccsFrac - ext.drainFrac - steamGen) * dt * 0.01;
    this.drumLevel -= this.faultState.coolantLeakRate * Math.sqrt(leakP) * dt;   // 破れ口から出る水は圧力差で決まる。減圧が終わると止まる
    this.drumLevel = clamp(this.drumLevel, -1.2, 1.2);

    // タービン/発電機
    var elecTarget = (this.turbineTripped || ext.genOnline === false) ? 0
      : d.ratedElectricMW * (ext.genOnline === null ? this.thermalFrac : 1) * tvEff * clamp(this.drumPressureMPa / d.drumPressureRatedMPa, 0, 1.15) * ext.elecEff;
    elecTarget = clamp(elecTarget, 0, d.ratedElectricMW * 1.1);
    this.electricMW += (elecTarget - this.electricMW) * (1 - Math.exp(-dt / (this.turbineTripped ? 0.7 : 4)));   // トリップは止め弁が 0.2 秒で閉じ、車室の蒸気だけが残る
    if (ext.genOnline === false) this.electricMW = 0;   // 発電機が系統から切れていれば送れない

    // ヨウ素/キセノン (正規化: 定格平衡 = 1)
    this.iodine += LAMBDA_I * (this.n - this.iodine) * dt;
    this.xenon += ( (GAMMA_XE * (LAMBDA_XE + XE_BURN_FULL) / (GAMMA_I + GAMMA_XE)) * this.n
      + (GAMMA_I * (LAMBDA_XE + XE_BURN_FULL) / (GAMMA_I + GAMMA_XE)) * this.iodine
      - (LAMBDA_XE + XE_BURN_FULL * this.n) * this.xenon ) * dt;
    this.xenon = clamp(this.xenon, 0, 20); this.iodine = clamp(this.iodine, 0, 20);

    // プロメチウム/サマリウム (定格平衡 = 1)
    this.promethium += LAMBDA_PM * (this.n - this.promethium) * dt;
    this.samarium += (LAMBDA_PM * this.promethium - LAMBDA_PM * this.n * this.samarium) * dt;
    this.samarium = clamp(this.samarium, 0, 20);

    // アラームとトリップ
    this._alarm('ORM_LOW', this.orm() < 15, 'ORM低下: 運転反応度余裕が15本相当未満');
    this._alarm('POWER_HIGH', this.n > 1.10, '原子炉出力高 (>110%)');
    this._alarm('FUEL_TEMP_HIGH', this.fuelTempC + (this.dryAddC || 0) > 1050, '燃料温度高');
    this._alarm('PRESS_HIGH', this.drumPressureMPa > 7.5, '気水分離器圧力高');
    this._alarm('LEVEL_LOW', this.drumLevel + this.swell < -0.55, '気水分離器水位低 (見かけ)');
    var flowInd = this._indicated('flow', this.flowFrac);
    this._alarm('FLOW_LOW', (this.flowFrac < 0.45 && this.thermalFrac > 0.25) || flowInd < ROD_BLOCK_FLOW_MIN, '再循環流量低');
    this._alarm('XE_HIGH', this.xenon > 1.6, 'キセノン蓄積高');
    // 核計装と引抜阻止(周期短・起動率高・中性子束高・検出器異常・ORM 不足・主循環流量不足)
    if (this.nis && NukeInst) {
      NukeInst.nisStep(this.nis, this.n, dt);
      var nr = NukeInst.nisRead(this.nis);
      var il = NukeInst.nisInterlocks(nr, { ormRods: this.orm(), ormMin: ROD_BLOCK_ORM_MIN, flowFrac: flowInd, flowMin: ROD_BLOCK_FLOW_MIN });
      this._alarm('SUR_HIGH', il.alarms.SUR_HIGH, '起動率高 (起動レンジ)');
      this._alarm('PERIOD_SHORT', il.alarms.PERIOD_SHORT, '周期短 (中間レンジ)');
      this._alarm('FLUX_HIGH', il.alarms.FLUX_HIGH, '中性子束高');
      this._alarm('DET_FAIL', il.alarms.DET_FAIL, '核計装 検出器故障');
      this._alarm('DET_DEV', il.alarms.DET_DEV, '核計装 チャンネル偏差大');
      // 物理起動: 保持点(各桁と 4%。周期が落ち着くまで引抜を止める)と ECP からのずれ
      var su = this.su;
      if (su && su.on && su.hold) {
        NukeInst.holdStep(su.hold, nr.nRef, nr.ranges.IR.rate, dt);
        if (su.hold.active) { il.block = true; il.why.push('HOLD'); }
        this._startupCheck(nr, dt);
      }
      this._alarm('ECP_DEV', !!(su && su.on && su.dev), '臨界予測棒位置からのずれ大');
      this._fluxInd = nr.fluxN;
      this._localStep(dt);
      if (ext.rodBlockExtra) { il.block = true; il.why.push(ext.rodBlockExtra); }
      var wasBlock = this.rodBlock;
      this.rodBlock = il.block && !this.azActive && !ext.rodBlockByp; this.rodBlockWhy = il.why;   // 引抜阻止は局所出力タブのインターロック(65-01)で除外できる
      // 臨界操作の保持点(HOLD)と、全棒が入っている停止中は、手順どおりの状態なので警報にしない。引抜阻止の灯と阻止そのものは働く(2026-12-26)
      this._alarm('ROD_BLOCK', this.rodBlock && il.why.join() !== 'HOLD' && this.rodInsertion < 0.99, '制御棒引抜阻止: ' + il.why.join(' '));
      if (this.rodBlock) {
        // 引いている途中なら、その場で止める
        ROD_GROUPS.forEach(function (k) { if (this.rodTargets[k] < this.rodGroups[k]) this.rodTargets[k] = this.rodGroups[k]; }, this);
        if (!wasBlock) this._event('ROD_BLOCK', '制御棒引抜阻止 (' + il.why.join(' ') + ')');
      }
    }
    if (ext.autoScram && !this.azActive && (this.drumPressureMPa > 7.9 || this.n > 1.25 || this.fuelTempC + (this.dryAddC || 0) > 1150)) {
      this._event('AUTO_AZ', '保護系による自動AZ (スクラム)');
      this.az5();
    }
    if (this.fuelTempC + (this.dryAddC || 0) > 1200 || this.thermalFrac > 2.6) this._coreDamage('燃料温度/出力が損傷域に到達');
  };

  Simulator.prototype._coreDamage = function (reason) {
    if (this.exploded) return;
    this.damaged = true; this.exploded = true;
    this._event('CORE_DAMAGE', '炉心損傷 (爆発相当): ' + reason);
    this.tripTurbine();
  };

  // dtReal [秒] を timeScale 倍して進める。内部はサブステップ分割で安定化する。
  Simulator.prototype.step = function (dtReal, timeScale) {
    var scale = timeScale || 1;
    var dtSim = Math.max(0, dtReal) * scale;
    if (dtSim === 0) return this.getState();
    // 反応度が大きい/暴走域では刻みを細かくする
    var maxDt = (Math.abs(this._reactivityBreakdown().totalPcm) > 250 || this.azActive) ? 0.02 : 0.1;
    var steps = Math.ceil(dtSim / maxDt);
    if (steps > 400000) steps = 400000; // 暴走防止 (呼び出し側は適度な dt を渡すこと)
    var h = dtSim / steps;
    for (var i = 0; i < steps; i++) this._substep(h);
    return this.getState();
  };

  Simulator.prototype.getState = function () {
    var rb = this._reactivityBreakdown();
    var trueLevel = this.drumLevel + this.swell;
    var pInd = this._indicated('power', this.n);
    var instruments = {};
    ['pressure', 'level', 'flow', 'power', 'fuelTemp', 'coolantTemp'].forEach(function (ch) {
      var s = this.sensorState[ch];
      instruments[ch] = s ? s.mode : 'ok';
    }, this);
    var ni = NukeInst || global.PPNukeInst;
    var nuclear = ni
      ? ni.computeMetrics(pInd, rb.totalPcm, { betaGroups: BETA_GROUPS, generationTime: this.def.generationTime })
      : { cps: clamp(Math.max(pInd, 1e-9) * 1e8, 0, 999999), fluxPct: Math.max(pInd, 1e-9) * 100, logFlux: Math.log10(Math.max(pInd, 1e-9)), logMeterPct: 0, omega: 0, periodS: Infinity, doublingTimeS: Infinity, surDpm: 0 };
    var rg = this.rodGroups || { C: this.rodX, A: this.rodX, B: this.rodX };
    var nis = (this.nis && ni && ni.nisRead) ? ni.nisRead(this.nis) : null;
    if (nis) {
      // 盤の計数率・中性子束・LOG FLUX・周期・SUR・倍加時間は検出器(健全なチャンネルの中央値)から。周期計は中性子束の増え方(d ln φ/dt)を測る物なので、
      // 中性子源と釣り合った未臨界では ∞・0 dpm(反応度からの安定周期は nuclear.stable に残す)。使うのは中間レンジ(全域を見る)、信用できない時は起動・出力レンジ
      nuclear.stable = { omega: nuclear.omega, periodS: nuclear.periodS, doublingTimeS: nuclear.doublingTimeS, surDpm: nuclear.surDpm };
      var rr = nis.ranges, src = rr.IR.nTrusted ? rr.IR : (rr.SR.inUse && rr.SR.nTrusted ? rr.SR : rr.PR), rt = src.rate || 0;
      nuclear.omega = rt; nuclear.surDpm = rt * 60 / Math.LN10;
      nuclear.periodS = Math.abs(rt) < 1e-6 ? Infinity : 1 / rt; nuclear.doublingTimeS = Math.abs(rt) < 1e-6 ? Infinity : Math.LN2 / rt;
      nuclear.cps = nis.cps; nuclear.cpsOvr = nis.cpsOvr;
      nuclear.fluxPct = nis.fluxN * 100; nuclear.logFlux = nis.logFlux;
      nuclear.logMeterPct = clamp((nis.logFlux - ni.LOG_MIN) / (ni.LOG_MAX - ni.LOG_MIN) * 100, 0, 100);
      nuclear.nis = nis;
    }
    return {
      t: this.t, plantId: this.def.id, icId: this.ic.id,
      powerFrac: pInd, thermalMW: this.thermalFrac * this.def.ratedThermalMW,
      thermalFrac: this.thermalFrac, electricMW: this.electricMW,
      gridDemandMW: this.gridDemandMW,
      reactivity: rb, ormRods: this.orm(),
      nuclear: nuclear,
      rodInsertion: this.rodX, rodInsertionEff: this.rodXeff,
      rodGroups: { C: rg.C, A: rg.A, B: rg.B },
      rodGroup: this.rodGroup || 'ALL',
      rodSpeed: this.rodSpeed || 'med',
      rodTarget: this.rodTarget,
      rodBlock: !!this.rodBlock, rodBlockWhy: (this.rodBlockWhy || []).slice(),
      startup: this._startupState(), local: this._localState(),
      rodWorth: this.rodWorthInfo(),
      azActive: this.azActive,
      svPos: this.svPos, pumpsRunning: Math.round(this.pumpsCommanded), flowFrac: this._indicated('flow', this.flowFrac),
      voidFrac: this.voidFrac, fuelTempC: this._indicated('fuelTemp', this.fuelTempC), coolantTempC: this._indicated('coolantTemp', this.coolantTempC),
      drumPressureMPa: this._indicated('pressure', this.drumPressureMPa),
      drumLevelIndicated: this._indicated('level', trueLevel), drumLevelTrue: this.drumLevel,
      feedFlowFrac: this.feedFlowFrac, feedValve: this.feedValve, feedAuto: this.feedAuto,
      turbineValve: this.turbineValve, turbineValveEff: (this.turbineValveEff != null ? this.turbineValveEff : this.turbineValve),
      turbineTripped: this.turbineTripped,
      iodine: this.iodine, xenon: this.xenon, samarium: this.samarium,
      decayHeatFrac: this.decayHeatFrac, maxPowerFrac: this.maxPowerFrac,
      alarms: this.alarms.slice(), damaged: this.damaged, exploded: this.exploded,
      trueValues: { powerFrac: this.n, drumPressureMPa: this.drumPressureMPa, drumLevelIndicated: trueLevel,
                    flowFrac: this.flowFrac, fuelTempC: this.fuelTempC, coolantTempC: this.coolantTempC },
      instruments: instruments,
      faults: this.getFaults()
    };
  };

  // 状態の保存と読込 (保存・読込の画面用)。def と ic は id で持つ。
  Simulator.prototype.serialize = function () {
    var o = {};
    for (var k in this) {
      if (!Object.prototype.hasOwnProperty.call(this, k) || k === 'def' || k === 'ic') continue;
      o[k] = this[k];
    }
    return JSON.parse(JSON.stringify({ plant: this.def.id, ic: this.ic.id, s: o }));
  };
  function restoreSimulator(saved) {
    var sim = createSimulator(saved.plant, saved.ic);
    var s = saved.s || {};
    for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) sim[k] = s[k];
    var base = createSimulator(saved.plant, saved.ic).ext;
    sim.ext = Object.assign(base, s.ext || {});
    if (!s.rodModel) {   // 2026-12-23 より前の保存: 棒の反応度の表し方が変わった分を相殺に入れ、総反応度を保つ
      var d0 = sim.def, G0 = sim.rodGroups || { C: sim.rodX, A: sim.rodX, B: sim.rodX }, E0 = sim.rodGroupsEff || { C: sim.rodXeff, A: sim.rodXeff, B: sim.rodXeff };
      ROD_GROUPS.forEach(function (k) { sim.reactivityOffsetPcm += ROD_WEIGHTS[k] * ((-d0.rodWorthPcm * rodWorthFrac(E0[k]) + d0.graphiteTipPcm * graphiteTipFrac(G0[k])) - (rodStaticPcm(d0, E0[k], G0[k]) - rodStaticPcm(d0, 0, 0))); });
      sim.rodModel = 2; sim.azX0 = null;
    }
    if (!sim.rodGroups) sim.rodGroups = { C: sim.rodX, A: sim.rodX, B: sim.rodX };
    if (!sim.rodGroupsEff) sim.rodGroupsEff = { C: sim.rodXeff, A: sim.rodXeff, B: sim.rodXeff };
    if (!sim.rodTargets) sim.rodTargets = { C: sim.rodTarget, A: sim.rodTarget, B: sim.rodTarget };
    if (!sim.rodGroup) sim.rodGroup = 'ALL';
    if (!sim.rodSpeed || !ROD_SPEEDS[sim.rodSpeed]) sim.rodSpeed = 'med';
    if (!s.nis && NukeInst && NukeInst.nisCreate) sim.nis = NukeInst.nisCreate(sim.n, 20261208);   // 第2段階より前の保存
    if (!s.su) sim.su = newStartup(false, sim.n);
    if (!s.lfd) sim.lfd = newLocal();   // 第3段階より前の保存
    if (typeof s.subcool !== 'boolean') sim.subcool = !!sim.ic.cold && sim.coolantTempC < rbmkSatTempC(sim.drumPressureMPa) - 0.5;
    return sim;
  }

  function createSimulator(plantId, icId) {
    var def = PLANT_DEFINITIONS[plantId || 'rbmk1000'];
    if (!def) throw new Error('unknown plant: ' + plantId);
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new Simulator(def, ic);
  }

  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createSimulator, restoreSimulator: restoreSimulator, rbmkSatTempC: rbmkSatTempC, PLANT_DEFINITIONS: PLANT_DEFINITIONS,
              INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator,
              rodWorthFrac: rodWorthFrac, graphiteTipFrac: graphiteTipFrac,
              BETA_GROUPS: BETA_GROUPS, BETA_TOTAL: BETA_TOTAL,
              ROD_SPEEDS: ROD_SPEEDS, ROD_WEIGHTS: ROD_WEIGHTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSim = api;
})(typeof window !== 'undefined' ? window : globalThis);

