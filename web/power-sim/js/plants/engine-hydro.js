/*
 * power-plant-sim / hydro engine (水力・揚水: フランシス形ポンプ水車 + 上下調整池 + 水撃)
 * 純JavaScript・依存なし。ブラウザ (window.PowerPlantSimHydro) と Node (module.exports) 両対応。
 * 既存 engine-steam.js の API 思想 (command* / getState / step(dtReal, timeScale) のサブステップ積分) を踏襲する。
 *
 * モデル方針 (詳細と出典は SPEC-hydro.md):
 *  - 出力は P = ρgQHη を式から解く。Q はガイドベーン開度と総落差・管路損失 (流量二乗) の
 *    釣合いから陰的に解き、落差は上下池の水収支で変動する水位から決まる。
 *  - 効率は運転点 (Q, H, N) に対する丘陵図の代表モデル (BEP からの二次低下 + 部分負荷
 *    振動領域の効率低下と圧力脈動を連続量として表現)。禁止帯フラグではない。
 *  - 水撃は Joukowsky 式 Δp = ρaΔv を基礎とし、圧力波速度は管路弾性込みの Korteweg 式。
 *    弁閉鎖時間 Tc と波の往復時間 Tr = 2L/a の関係で急閉 (Joukowsky 全量) / 緩閉
 *    (Michaud 式) を切り替え、Allievi の包絡の範囲で最大圧力上昇を与える。
 *  - 揚水はポンプ逆特性で消費電力と揚水量を解く。往復効率は固定値ではなく、
 *    発電・揚水それぞれの計算の積 (エネルギー積算の比) として出る。
 *  - 回転数変動は GD2 (慣性定数 H) の運動方程式とガバナ一次モデルで解き、
 *    負荷遮断時は圧力上昇 (ガイドベーン閉鎖に伴う水撃) と連成させる。
 * 教育・ゲーム用途のオリジナル実装。実プラントの運転訓練・運転操作には使用できない。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // ================================================================
  // 1. 物理定数・水撃の基礎式 (出典は SPEC-hydro.md)
  // ================================================================
  var RHO = 998;              // 水の密度 [kg/m3] (20℃, CRC Handbook)
  var G = 9.80665;            // 標準重力加速度 [m/s2] (NIST)
  var K_WATER = 2.2e9;        // 水の体積弾性率 [Pa] (20℃, 標準流体力学教科書)
  var E_STEEL = 200e9;        // 鋼のヤング率 [Pa]
  var P_ATM_PA = 101325;      // 標準大気圧 [Pa]
  var P_VAPOR_PA = 2339;      // 水の飽和蒸気圧 [Pa] (20℃)

  // 圧力波速度 (Korteweg 式): 管壁の弾性で純水中の音速 sqrt(K/ρ) より低下する。
  // a = sqrt(K/ρ) / sqrt(1 + (K/E)(D/e) c1), c1 は管の拘束条件係数 (両端固定で 1-ν^2 ≈ 0.91)
  function waveSpeed(rho, K, E, D, e, c1) {
    var a0 = Math.sqrt(K / rho);
    return a0 / Math.sqrt(1 + (K / E) * (D / e) * (c1 === undefined ? 0.91 : c1));
  }
  // Joukowsky 式: 瞬時閉鎖時の圧力上昇 Δp = ρ a Δv [Pa] / 水頭換算 ΔH = a Δv / g [m]
  function joukowskyPa(deltaV, a, rho) { return (rho || RHO) * (a || PLANT.waveSpeedMs) * deltaV; }
  function joukowskyHead(deltaV, a) { return (a || PLANT.waveSpeedMs) * deltaV / G; }
  // Allievi / Michaud: 閉鎖時間 Tc と往復時間 Tr = 2L/a の関係で最大水頭上昇を返す。
  //  Tc <= Tr (急閉): Joukowsky 全量 ΔH = a v0 / g
  //  Tc >  Tr (緩閉): Michaud ΔH = 2 L v0 / (g Tc)  (特性曲線法の包絡の一次近似)
  function maxSurgeHead(v0, closureTimeS, L, a) {
    var Tr = 2 * L / a;
    if (closureTimeS <= Tr) return a * v0 / G;
    return 2 * L * v0 / (G * closureTimeS);
  }

  // ================================================================
  // 2. プラント定義 (代表的大規模揚水: 奥多々良木級)
  // ================================================================
  // 諸元の出典は SPEC-hydro.md の対応表を参照。公表値と同定値を区別してある。
  var PLANT = {
    id: 'hydro-okutataragi', name: '揚水式水力 フランシス形ポンプ水車 1932MW級 (奥多々良木級)',
    units: 6,                              // ポンプ水車台数 (既設4台 310MW級 + 増設2台 370MW級を等価6台で集約)
    ratedGrossMW: 1932,                    // 認可出力合計 [MW] (関西電力公表)
    ratedSpeedRpm: 360,                    // 定格回転数 (60Hz, 20極同期機)
    gridFreqHz: 60,
    grossHeadRatedM: 387.5,                // 最大有効落差 [m] (公表)
    designHeadM: 383.4,                    // 設計落差 [m] (公表)
    qGenRatedTotalM3s: 594,                // 最大使用水量 合計 [m3/s] (公表: 376+218)
    qPumpRatedTotalM3s: 485,               // 最大揚水量 合計 [m3/s] (公表)
    upperTotalM3: 33387000,                // 上池 総貯水容量 [m3] (公表)
    lowerTotalM3: 19440000,                // 下池 総貯水容量 [m3] (公表)
    usableVolumeM3: 17380000,              // 有効貯水容量 [m3] (公表, 下池)
    upperAreaM2: 621000,                   // 上池水面面積 (有効容量/水位変動幅28m から同定)
    lowerAreaM2: 668000,                   // 下池水面面積 (有効容量/水位変動幅26m から同定)
    upperLevelRangeM: 28, lowerLevelRangeM: 26,
    // 水圧管路 (3条, 1条あたり2台分を通水)。長さ・径は公表レンジ内の代表値、肉厚は同定値。
    penstockCount: 3, penstockLengthM: 650, penstockDiameterM: 4.9, penstockWallM: 0.055,
    // 管路損失: 定格流量時に総落差の約3.6% (14.0m) となるよう同定した二乗損失係数
    //   hL = lossK * Qtotal^2  (Qtotal は全台合計流量)
    lossK: 14.0 / (594 * 594),
    etaTurbineBEP: 0.905,                  // 水車最高効率 (フランシス形ポンプ水車の公表レンジ 0.90-0.93 内)
    etaPumpBEP: 0.895,                     // ポンプ最高効率 (同 0.88-0.91 内)
    etaGenerator: 0.985, etaMotor: 0.985,  // 発電電動機効率
    inertiaHSec: 5.0,                      // 回転体慣性定数 H [s] (GD2 相当, 大形水車発電機の代表レンジ 4-6s)
    droop: 0.04,                           // ガバナ速度調定率 4%
    runnerDiameterM: 5.6,                  // ランナ径 (同定値, 比速度から)
    suctionHeadM: -55,                     // 吸出し高さ相当 (地下式高落差揚水ランナの押込水頭, 定格で余裕>1となる同定値)
    auxRateRated: 0.008                    // 所内率 (水力は小さい)
  };
  PLANT.waveSpeedMs = waveSpeed(RHO, K_WATER, E_STEEL, PLANT.penstockDiameterM, PLANT.penstockWallM);
  PLANT.waveRoundTripS = 2 * PLANT.penstockLengthM / PLANT.waveSpeedMs;
  PLANT.penstockAreaM2 = Math.PI * Math.pow(PLANT.penstockDiameterM / 2, 2);

  var INITIAL_CONDITIONS = {
    rated:   { id: 'rated',   name: '定格発電中',     mode: 'generate', loadFrac: 1.0, upperFrac: 0.75 },
    load50:  { id: 'load50',  name: '50%発電中',      mode: 'generate', loadFrac: 0.5, upperFrac: 0.60, units: 4 },
    pumping: { id: 'pumping', name: '定格揚水中',     mode: 'pump',     loadFrac: 1.0, upperFrac: 0.35 },
    standby: { id: 'standby', name: '待機 (両池中位)', mode: 'standby', loadFrac: 0,   upperFrac: 0.50 }
  };

  // ================================================================
  // 3. 効率モデル (丘陵図の代表的扱い)
  // ================================================================
  // 単位流量 q = Q_unit / Q_BEP_unit、単位回転数・単位落差で正規化した運転点に対し、
  // BEP からの二次低下を基本形とし、部分負荷振動領域 (ドラフトチューブ旋回流域) では
  // 効率の追加低下と圧力脈動 (振動指標) が連続量として現れる。丘陵図の等効率線の
  // 実形状 (BEP を頂点とする同心楕円状 + 振動領域の落ち込み) の代表モデルである。
  function turbineEta(q, headRatio, speedRatio) {
    // headRatio/speedRatio のずれは単位流量・単位回転数のずれとして効く
    var qEff = q * Math.sqrt(Math.max(headRatio, 0.05)) / Math.max(speedRatio, 0.2);
    var eta = PLANT.etaTurbineBEP * (1 - 0.55 * Math.pow(qEff - 1, 2) - 0.10 * Math.pow(Math.max(0, 0.6 - qEff), 2) * 4);
    // 振動領域: q ≈ 0.45-0.65 で旋回流による落ち込み (深さ約5ポイント, ガウス形)
    eta -= 0.05 * Math.exp(-Math.pow((qEff - 0.55) / 0.09, 2));
    // 過負荷側の落ち込み
    eta -= 0.06 * Math.pow(Math.max(0, qEff - 1.12), 2) * 8;
    return clamp(eta, 0.30, PLANT.etaTurbineBEP);
  }
  // 振動領域の振動・圧力脈動指標 (0..1)。効率低下と同じ物理 (旋回流) から出す連続量。
  function roughZoneIndex(q, headRatio, speedRatio) {
    var qEff = q * Math.sqrt(Math.max(headRatio || 1, 0.05)) / Math.max(speedRatio || 1, 0.2);
    var partLoad = Math.exp(-Math.pow((qEff - 0.55) / 0.11, 2));       // 部分負荷ラフ
    var highLoad = 0.5 * Math.exp(-Math.pow((qEff - 1.10) / 0.05, 2)); // 過負荷ラフ (BEP ではほぼ 0)
    return clamp(partLoad + highLoad, 0, 1);
  }
  function pumpEta(q) {
    var eta = PLANT.etaPumpBEP * (1 - 0.65 * Math.pow(q - 1, 2));
    eta -= 0.04 * Math.exp(-Math.pow((q - 0.6) / 0.10, 2)); // ポンプ側の不安定域 (サージング近傍)
    return clamp(eta, 0.30, PLANT.etaPumpBEP);
  }
  // 比速度 (流量比速度) nq = N sqrt(Q_unit) / H^(3/4)  [rpm, m3/s, m]
  function specificSpeedQ(Nrpm, qUnit, H) { return Nrpm * Math.sqrt(Math.max(qUnit, 0)) / Math.pow(Math.max(H, 1), 0.75); }
  // キャビテーション指標: 必要トーマ係数 (比速度と運転点の経験式) に対する
  // プラント側トーマ係数の余裕。margin < 1 で発生域。厳密予測ではなく指標 (SPEC参照)。
  function cavitationMargin(qUnit, Hnet, speedRatio) {
    var nq = specificSpeedQ(PLANT.ratedSpeedRpm * (speedRatio || 1), qUnit, Hnet);
    var sigmaReq = 0.00042 * Math.pow(nq, 1.55) * (1 + 0.8 * Math.pow(Math.abs(qUnit / (PLANT.qGenRatedTotalM3s / PLANT.units) - 1), 2));
    // プラント側: 利用可能吸込水頭 = 大気圧水頭 - 蒸気圧水頭 + 吸出し高さ (押込側を正)
    var NPSHa = (P_ATM_PA - P_VAPOR_PA) / (RHO * G) - PLANT.suctionHeadM;
    var sigmaPlant = NPSHa / Math.max(Hnet, 1);
    return { sigmaReq: sigmaReq, sigmaPlant: sigmaPlant, margin: sigmaPlant / Math.max(sigmaReq, 1e-9) };
  }

  // ================================================================
  // 4. シミュレータ本体
  // ================================================================
  function HydroSim(ic) {
    var P = PLANT;
    this.ic = ic; this.def = P; this.t = 0;
    this.mode = ic.mode;                                   // 'generate' | 'pump' | 'standby'
    this.unitsOnline = ic.units || P.units;                // 運転台数(待機中は、次に起動する台数)
    this.uRun = []; for (var ui = 0; ui < P.units; ui++) this.uRun.push(ui < this.unitsOnline);   // どの台か(1〜6号)
    this.noWaterS = [0, 0, 0, 0, 0, 0];
    this.ivSeq = ['', '', '', '', '', ''];                 // 主操作盤の「入口弁 開」: バイパス弁 → 入口弁 → バイパス弁 閉 の途中
    this.gatePos = 1; this.gateCmd = 1;                    // 取水ゲート(全開 ⇔ 全閉 120 秒)
    this.dfimSet = [310, 310]; this.dfimMW = [310, 310];   // 5・6号の揚水入力 [MW] 指令・今の値
    this.prot = null;                                      // 保護の「使用」(hydro-bop.js のインターロック盤が毎回入れる)
    this.loadHold = false;                                 // サージ水位が大きい間の 起動・負荷変更 阻止
    this.stopAfter = false; this.tripCause = '';           // 保護で止める途中(ガイドベーン全閉で停止)・その原因
    this.syncPhase = 0; this.syncReq = false; this.cavS = 0; // 同期検定器の位相 [度]・遮断器の投入待ち・キャビテーションの続いた時間
    // 主操作盤の機器 (2026-12-09 監査: 表示だけだったボタンを実働化)。系統は 3 つ、各 2 台までの集約モデル
    this.airOn = [true, true, true];        // 給気 (圧縮空気): 切ったまま運転を続けると約 2 分で調速機圧が落ち、その系統は停止
    this.airTimer = [0, 0, 0];
    this._pvInit(); // 配管操作の盤の弁 (入口弁・バイパス弁・吸出し管ゲート。js/plants/pipe-valves.js)
    this.upperVolumeM3 = P.usableVolumeM3 * ic.upperFrac;
    this.lowerVolumeM3 = P.usableVolumeM3 * (1 - ic.upperFrac) + (P.lowerTotalM3 - P.usableVolumeM3) * 0;
    // 注: 水収支の検証のため「有効容量の枠内」で両池を管理し、合計を一定に保つ
    this.lowerVolumeM3 = P.usableVolumeM3 - this.upperVolumeM3;
    this.totalVolumeM3 = this.upperVolumeM3 + this.lowerVolumeM3;
    this.gv = ic.mode === 'generate' ? ic.loadFrac : (ic.mode === 'pump' ? 0.9 : 0); // ガイドベーン開度 0..1
    this.gvTarget = this.gv;
    this.gvRatePerS = 1 / 12;                              // 通常の全閉時間 12秒相当 (緩閉)
    this.flowM3s = 0;                                      // 正: 発電方向
    this.speedRpm = P.ratedSpeedRpm;
    this.synchronized = ic.mode !== 'standby';
    this.isolated = false;                                 // 負荷遮断 (系統から分離) 状態
    this.startSeq = null;                                  // 起動の途中 { kind: 'gen'|'pump', ... }
    this.rotDir = ic.mode === 'pump' ? -1 : 1;             // 回る向き (+1 発電 / -1 揚水)
    this.powerDemandMW = P.ratedGrossMW * (ic.mode === 'generate' ? ic.loadFrac : 0);
    this.govAuto = true;
    this._surgeArmed = true;                               // 閉鎖エピソードごとのサージ発生ガード
    this.surgeHeadM = 0;                                   // 水撃による水頭変動 (現在値)
    this.surgePeakM = 0; this.surgeT = 1e9;                // 直近イベントのピークと経過時間
    this.surgeAmpM = 0;
    this.energyGenMWh = 0; this.energyPumpMWh = 0;         // エネルギー積算 (往復効率の分子分母)
    this.volumeResidualM3 = 0;
    this.grossMW = 0; this.pumpInputMW = 0;
    this.alarms = []; this.events = [];
    this.hydroCal = 1.0;
    // 定格点で釣り合うよう同定: 定格流量・定格落差での計算出力が公表出力に一致する係数 (IC非依存)
    var run0 = this.uRun, mode0 = this.mode; this.uRun = [true, true, true, true, true, true]; this.mode = 'generate';   // 係数は 6 台・発電で決める
    var stRated = this._hydraulics(1.0, P.grossHeadRatedM);
    var pRatedCalc = this._genPowerMW(stRated);
    if (pRatedCalc > 1) this.hydroCal = P.ratedGrossMW / pRatedCalc;
    this.uRun = run0; this.mode = mode0;
    if (ic.mode === 'standby') this.speedRpm = 0;
    // 部分負荷発電 IC では目標出力に釣り合う初期ガイドベーン開度を二分探索で求める
    if (ic.mode === 'generate' && ic.loadFrac > 0 && ic.loadFrac < 0.99) {
      var lo = 0.05, hi = 1.0, Hg0 = this._grossHead(), targetMW = P.ratedGrossMW * ic.loadFrac;
      for (var bi = 0; bi < 24; bi++) {
        var mid = 0.5 * (lo + hi);
        if (this._genPowerMW(this._hydraulics(mid, Hg0)) < targetMW) lo = mid; else hi = mid;
      }
      this.gv = 0.5 * (lo + hi);
      this.gvTarget = this.gv;
    }
    var HgInit = this._grossHead();
    var s0 = this._hydraulics(this.gv, HgInit);
    if (ic.mode === 'generate') {
      this.flowM3s = s0.q;
      this.grossMW = this._genPowerMW(s0);
      this.currentHead = { gross: HgInit, loss: s0.hLoss, net: s0.hNet };
      this.currentEta = s0.q > 0.5 ? turbineEta((s0.q / this.unitsOnline) / (P.qGenRatedTotalM3s / P.units), s0.hNet / P.designHeadM, 1) : 0;
      this.currentRough = s0.q > 0.5 ? roughZoneIndex((s0.q / this.unitsOnline) / (P.qGenRatedTotalM3s / P.units), s0.hNet / P.designHeadM, 1) : 0;
    } else if (ic.mode === 'pump') {
      this._pbMW = this._pumpBaseMW(HgInit);
      var qP0 = this._pumpFlow(this.gv, HgInit);
      var hLossP0 = P.lossK * qP0 * qP0;
      this.flowM3s = -qP0;
      this.pumpInputMW = this._pumpInputMW(qP0, HgInit);
      this.currentHead = { gross: HgInit, loss: hLossP0, net: HgInit + hLossP0 };
      this.currentEta = pumpEta((qP0 / this.unitsOnline) / (P.qPumpRatedTotalM3s / P.units));
      this.currentRough = 0;
    } else {
      this.flowM3s = 0;
      this.currentHead = { gross: HgInit, loss: 0, net: HgInit };
      this.currentEta = 0; this.currentRough = 0;
    }
    this.currentCavitation = cavitationMargin(Math.abs(this.flowM3s) / Math.max(this.unitsOnline, 1), Math.max(this.currentHead.net, 1), 1);
  }

  var LOWER_DEAD = PLANT.lowerTotalM3 - PLANT.usableVolumeM3;   // 下池の有効水位より下の水 [m3](約 206 万 m³。有効容量の 12 %)
  // 水が通れる台数: 運転中の台ごとの (入口弁 × 吸出し管ゲート) の合計 × 取水ゲート × 池に水があるか。
  // 揚水では、5・6号(可変速)を回転で決まる入力の割合で数える(定速機 1 台の入力 = 1)
  var VF = function (p) { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); };
  HydroSim.prototype._uWater = function (k) { return this.pvF('iv' + (k + 1)) * this.pvF('dg' + (k + 1)); };
  HydroSim.prototype._uWeight = function (k) { return this.mode === 'pump' && k >= 4 ? clamp(this.dfimMW[k - 4] / (this._pbMW || 312), 0.6, 1.3) : 1; };
  HydroSim.prototype._srcF = function () {
    var P = PLANT, src = this.mode === 'pump' ? this.lowerVolumeM3 + LOWER_DEAD : this.upperVolumeM3;
    return VF(this.gatePos) * clamp(src / P.usableVolumeM3 / 0.004, 0, 1);
  };
  HydroSim.prototype._uFr = function (k) { return this.uF ? this.uF[k] : +!!this.uRun[k]; };   // 1 台ごとのガイドベーンの開き。運転中に 1 台だけ入れる・止める時は約 8 秒かけて変わる
  HydroSim.prototype._uOn = function () {
    var s = 0; for (var k = 0; k < PLANT.units; k++) s += this._uFr(k) * this._uWater(k) * this._uWeight(k);
    return s * this._srcF();
  };
  HydroSim.prototype._grossHead = function () {
    var P = PLANT;
    var upperLevel = this.upperVolumeM3 / P.upperAreaM2;   // 有効容量下端を 0 とする水位
    var lowerLevel = this.lowerVolumeM3 / P.lowerAreaM2;
    // 定格水位組合せ (upperFrac 0.75 側) で grossHeadRated になるよう基準を置く
    var upperRef = P.usableVolumeM3 * 0.75 / P.upperAreaM2;
    var lowerRef = P.usableVolumeM3 * 0.25 / P.lowerAreaM2;
    return P.grossHeadRatedM + (upperLevel - upperRef) - (lowerLevel - lowerRef);
  };
  // 発電方向の水理: Q は gv と落差・損失の釣合いから陰的に解く
  //   Q = C * gv * sqrt(Hgross - lossK Q^2)  =>  Q = C gv sqrt(Hgross) / sqrt(1 + (C gv)^2 lossK)
  //   C は定格点 (gv=1, Hgross=387.5) で Q=594 となるよう決まる定数 (台数で比例)。
  HydroSim.prototype._hydraulics = function (gv, Hgross) {
    var P = PLANT;
    var Ctotal = (P.qGenRatedTotalM3s / Math.sqrt(P.grossHeadRatedM - P.lossK * P.qGenRatedTotalM3s * P.qGenRatedTotalM3s));
    var C = Ctotal * (this._uOn() / P.units) * Math.max(gv, 0);
    var Hg = Math.max(Hgross, 0);
    var q = C * Math.sqrt(Hg) / Math.sqrt(1 + C * C * P.lossK);
    var hLoss = P.lossK * q * q;
    var hNet = Math.max(Hg - hLoss, 0);
    return { q: q, hLoss: hLoss, hNet: hNet };
  };
  HydroSim.prototype._genPowerMW = function (st) {
    var P = PLANT;
    if (st.q <= 0.01) return 0;
    var qUnit = st.q / Math.max(this._uOn(), 0.05);
    var qBEP = P.qGenRatedTotalM3s / P.units;
    var eta = turbineEta(qUnit / qBEP, st.hNet / P.designHeadM, this.speedRpm / P.ratedSpeedRpm);
    return RHO * G * st.q * st.hNet * eta * P.etaGenerator * this.hydroCal / 1e6;
  };
  // 揚水方向: ポンプ特性 H_pump(Q) と管路所要水頭の交点で流量が決まる。
  // ガイドベーン開度で特性を絞る一次モデルとし、所要水頭で割って解く。
  HydroSim.prototype._pumpFlow = function (gv, Hgross) {
    var P = PLANT;
    var qBEPtotal = P.qPumpRatedTotalM3s * (this._uOn() / P.units);
    // 定格揚水点 (Hgross=387.5, Q=485) を通るよう基準化した開度-流量関係 + 落差補正
    var q = gv * qBEPtotal * Math.sqrt((P.grossHeadRatedM + P.lossK * qBEPtotal * qBEPtotal) / Math.max(Hgross + P.lossK * qBEPtotal * qBEPtotal, 1));
    return clamp(q, 0, qBEPtotal * 1.15);
  };
  // 今の落差で、定速機 1 台が揚水する時の入力 [MW](5・6号の入力の割合を決める基準)
  HydroSim.prototype._pumpBaseMW = function (Hgross) {
    var P = PLANT, Qt = P.qPumpRatedTotalM3s, h = P.lossK * Qt * Qt, q = 0.9 * Qt / P.units * Math.sqrt((P.grossHeadRatedM + h) / Math.max(Hgross + h, 1));
    var ht = Hgross + P.lossK * Math.pow(q * P.units, 2);
    return RHO * G * q * ht / pumpEta(q / (Qt / P.units)) / P.etaMotor / 1e6;
  };
  HydroSim.prototype._pumpInputMW = function (qPump, Hgross) {
    var P = PLANT;
    if (qPump <= 0.01) return 0;
    var hTotal = Hgross + P.lossK * qPump * qPump;         // 揚程 = 総落差 + 損失
    var qUnit = qPump / Math.max(this._uOn(), 0.05);
    var qBEP = P.qPumpRatedTotalM3s / P.units;
    var eta = pumpEta(qUnit / qBEP);
    return RHO * G * qPump * hTotal / eta / P.etaMotor / 1e6;
  };

  // ---- 操作API ----
  HydroSim.prototype._event = function (type, msg) {
    this.events.push({ t: this.t, type: type, msg: msg });
    if (this.events.length > 500) this.events.shift();
  };
  HydroSim.prototype._alarm = function (id, active, msg) {
    var has = this.alarms.some(function (a) { return a.id === id; });
    if (active && !has) { this.alarms.push({ id: id, msg: msg, since: this.t }); this._event('ALARM', msg); }
    if (!active && has) this.alarms = this.alarms.filter(function (a) { return a.id !== id; });
  };
  // 運転の切り替え(実機の順序どおり。2026-12-12 ユーザーの指示「リアルじゃない不具合は全部直して」):
  // - 発電: 待機からガイドベーンを起動開度に開け、水の力で昇速 → 定格 ±0.5% で自動並列 → 負荷制御。止まっていなくても(発電の向きに惰性で回っていれば)起動できる。
  // - 揚水: ポンプ水車は回る向きが逆なので、止まっている時(定格の 5% 未満)だけ起動できる。給気でランナ室の水を押し下げ、
  //   始動装置(SFC)で約 4 分かけて逆向きに定格まで昇速 → 並列 → 排気・呼び水(30 秒)→ ガイドベーンを開けて揚水。
  // - 停止: ガイドベーンを閉じ解列。惰性で回り下がり、定格の 25% 以下でブレーキをかけて止める。
  HydroSim.prototype.setMode = function (mode) {
    if (['generate', 'pump', 'standby'].indexOf(mode) < 0) return false;
    if (mode === this.mode) return false;
    var P = PLANT, turning = this.speedRpm > P.ratedSpeedRpm * 0.05;
    if (this.coverFail && mode !== 'standby') { this._event('IL_FAIL', '起動不可: 水車 上蓋 破損・発電所内 浸水'); return false; }
    if (mode === 'pump' && turning) { this._event('IL_FAIL', '揚水起動不可: 回転中 (止まるのを待つ)'); return false; }
    if (mode === 'generate' && (this.mode === 'pump' || (this.rotDir < 0 && turning))) { this._event('IL_FAIL', '発電起動不可: 揚水の向きに回転中 (止まるのを待つ)'); return false; }
    if (mode !== 'standby' && this.loadHold) { this._event('IL_FAIL', '起動阻止: サージ水位 高 (収まるのを待つ)'); return false; }
    var unload = mode === 'standby' && this.mode === 'generate' && this.synchronized;
    this.mode = mode; this.syncReq = false; this.stopAfter = false;
    if (mode !== 'standby') this.tripCause = '';
    // 発電の停止: ガイドベーンを閉じて出力を絞り切ってから解列する(出力を持ったまま切り離すと回転が上がるため)
    this.synchronized = unload; this.isolated = false;
    if (mode === 'standby') { this.gvTarget = 0; this.startSeq = null; this._event('MODE', unload ? '停止 (ガイドベーン 閉)' : '停止 (解列・ガイドベーン 閉)'); return true; }
    this.gvRatePerS = 1 / 12; this.govAuto = true;
    if (mode === 'generate') {
      this.rotDir = 1; this.startSeq = { kind: 'gen', t: 0, ok: 0 };
      this._event('MODE', '発電起動 (昇速中)');
    }
    if (mode === 'pump') {
      this.rotDir = -1; this.gvTarget = 0; this.startSeq = { kind: 'pump', t: 0, phase: 'sfc' };
      this._event('MODE', '揚水起動 (給気・SFC で昇速中)');
    }
    return true;
  };
  HydroSim.prototype.setPowerDemandMW = function (mw) {
    this.powerDemandMW = clamp(mw, 0, PLANT.ratedGrossMW * 1.02);   // 出力指令を変えるだけ (運転の切り替えはしない)
    this.govAuto = true;
  };
  HydroSim.prototype.setGuideVane = function (gv, ratePerS) {
    this.gvTarget = clamp(gv, 0, 1);
    if (ratePerS) this.gvRatePerS = clamp(ratePerS, 0.02, 20);
    this.govAuto = false;
  };
  HydroSim.prototype._sysUnits = function (i) { return (this.uRun[i * 2] ? 1 : 0) + (this.uRun[i * 2 + 1] ? 1 : 0); };
  HydroSim.prototype._uBad = function (k) { return !!(this._fl && this._fl.some(function (e) { return e.type === 'unit.trip' && (e.target || 1) - 1 === k; })); };
  HydroSim.prototype._uCount = function () { var n = 0; for (var k = 0; k < PLANT.units; k++) if (this.uRun[k]) n++; this.unitsOnline = n; return n; };
  // 1 台ずつの入り切り(k = 0〜5)。最後の 1 台を止めると待機になる(待機中の印は「次に起動する台」)
  HydroSim.prototype.setUnit = function (k, on) {
    if (on && this._uBad(k)) { this._event('IL_FAIL', (k + 1) + '号 起動不可: 保護トリップ中'); return false; }
    if (!on && this.uRun[k] && this.unitsOnline <= 1 && this.mode !== 'standby') { this.setMode('standby'); return true; }
    this.uRun[k] = !!on; this.noWaterS[k] = 0; this._uCount(); return true;
  };
  HydroSim.prototype.valveOpenAt = function (i) { return this.pvPos('iv' + (i * 2 + 1)) > 0.5 || this.pvPos('iv' + (i * 2 + 2)) > 0.5; };
  HydroSim.prototype.setAir = function (i, on) { on = !!on; if (this.airOn[i] === on) return false; this.airOn[i] = on; this._event(on ? 'AIR_ON' : 'AIR_OFF', (i + 1) + ' 系統 給気 ' + (on ? '入' : '切')); return true; };
  HydroSim.prototype.setAirAll = function (on) { var ch = false; for (var i = 0; i < 3; i++) ch = this.setAir(i, on) || ch; return ch; };
  // 主操作盤の「入口弁 開・閉」(2 台ずつ)。開は、バイパス弁で均圧 → 入口弁 → バイパス弁 閉 を順に行う(約 80 秒)。系統盤の弁と同じ物を動かす
  HydroSim.prototype.sysValve = function (i, open) {
    var blk = 0;
    for (var k = i * 2; k < i * 2 + 2; k++) {
      if (open) {
        if (this.pvPos('dg' + (k + 1)) < 0.99) { this._event('VALVE_BLOCK', (k + 1) + '号 入口弁: 吸出し管ゲートが全開でない'); blk++; continue; }
        if (this.pvPos('iv' + (k + 1)) < 0.999) { this.ivSeq[k] = 'byp'; this.valveCmd('byp' + (k + 1), true); }
      } else { this.ivSeq[k] = ''; this.valveCmd('byp' + (k + 1), false); this.valveCmd('iv' + (k + 1), false); }
    }
    if (blk === 2) return false;   // 2 台とも開けられない時は、開いたことにしない
    this._event(open ? 'VALVE_OPEN' : 'VALVE_CLOSE', (i + 1) + ' 系統 入口弁 ' + (open ? '開' : '閉'));
    return true;
  };
  HydroSim.prototype.toggleValve = function (i) { var to = !this.valveOpenAt(i); this.sysValve(i, to); return to; };
  HydroSim.prototype._valveSeqStep = function () {
    for (var k = 0; k < PLANT.units; k++) {
      var q = this.ivSeq[k], n = k + 1; if (!q) continue;
      if (q === 'byp' && this.pvPos('byp' + n) >= 0.99) { if (this.valveCmd('iv' + n, true)) this.ivSeq[k] = ''; else this.ivSeq[k] = 'iv'; }
      else if (q === 'iv' && this.pvPos('iv' + n) >= 0.999) { this.valveCmd('byp' + n, false); this.ivSeq[k] = ''; }
    }
  };
  HydroSim.prototype.closeAllInlet = function () { for (var i = 0; i < 3; i++) this.sysValve(i, false); };
  HydroSim.prototype.setUnitsOnline = function (n) { // 増やす時は番号の小さい台から、減らす時は大きい台から。故障で止まった台は数に入れられない
    var self = this, avail = 0, k; for (k = 0; k < PLANT.units; k++) if (!this._uBad(k)) avail++;
    n = clamp(Math.round(n), Math.min(1, avail), avail);
    for (k = 0; k < PLANT.units; k++) if (this.uRun[k] && this._uBad(k)) this.uRun[k] = false;
    this._uCount();
    for (k = 0; k < PLANT.units && this.unitsOnline < n; k++) if (!this.uRun[k] && !this._uBad(k)) { this.uRun[k] = true; this.noWaterS[k] = 0; self._uCount(); }
    for (k = PLANT.units - 1; k >= 0 && this.unitsOnline > n; k--) if (this.uRun[k]) { this.uRun[k] = false; self._uCount(); }
  };
  HydroSim.prototype.setGovernorAuto = function (on) { this.govAuto = !!on; };
  // 負荷遮断: 電気的負荷が消え、ガイドベーンが closureTimeS で閉じる。圧力上昇と回転数上昇が連成する。
  HydroSim.prototype.commandLoadRejection = function (closureTimeS) {
    var Tc = clamp(closureTimeS || 12, 0.05, 120);
    this.syncReq = false;
    if (this.mode === 'standby') { this.synchronized = false; this.gvTarget = 0; return true; }   // 停止の途中・待機中は、解列するだけ
    this.isolated = true; this.synchronized = false;
    if (this._fv('gv.stuck') == null) this._startSurge(Tc);   // 固着して閉じなければ水撃も出ない
    this.gvTarget = 0; this.gvRatePerS = 1 / Tc; this.govAuto = false;
    this._event('LOAD_REJECTION', '負荷遮断 (ガイドベーン閉鎖時間 ' + Tc + 's)');
    return true;
  };
  // 保護停止・緊急停止: 遮断器を開き、ガイドベーンを 6 秒で閉じて、そのまま止める(無負荷の回転には残らない)。
  // closeInlet: 入口弁も閉じる(過速度・緊急停止・浸水)
  HydroSim.prototype.commandTrip = function (cause, closeInlet) {
    this.tripCause = cause || '保護停止'; this.syncReq = false;
    if (closeInlet && !this.coverFail) this.closeAllInlet();
    if (this.mode === 'standby') { this.gvTarget = 0; this.synchronized = false; return true; }
    this.commandLoadRejection(6); this.startSeq = null; this.stopAfter = true;
    return true;
  };
  // 遮断器の投入。同期検定(prot.sync)が「使用」なら、周波数と位相が合った時に入る。「除外」で位相がずれたまま入れると、電気の衝撃で保護トリップになる
  HydroSim.prototype.commandResync = function () {
    if (this.stopAfter) { this._event('IL_FAIL', '並列不可: 停止中'); return false; }
    if (this.loadHold) { this._event('IL_FAIL', '並列阻止: サージ水位 高 (収まるのを待つ)'); return false; }
    if (Math.abs(this.speedRpm - PLANT.ratedSpeedRpm) > PLANT.ratedSpeedRpm * 0.02) {
      this._event('IL_FAIL', '並列不可: 回転数が定格±2%外'); return false;
    }
    if (this.prot && this.prot.sync) { this.syncReq = true; this._event('SYNC_WAIT', '同期検定 投入待ち'); return true; }
    if (this.prot && Math.abs(this.syncPhase) > 30) { this._event('SYNC_NG', '非同期投入: 位相差 ' + Math.abs(this.syncPhase).toFixed(0) + ' 度、保護トリップ'); this.commandTrip('非同期投入'); return false; }
    this.isolated = false; this.synchronized = true; this.govAuto = true; this.gvRatePerS = 1 / 12;
    this._event('SYNC', '再並列'); return true;
  };
  // 水撃イベント開始: 現在の管内流速と閉鎖時間から Allievi/Michaud 包絡でピークを決める
  HydroSim.prototype._startSurge = function (closureTimeS) {
    var P = PLANT;
    var qPerPenstock = Math.abs(this.flowM3s) / P.penstockCount;
    var v0 = qPerPenstock / P.penstockAreaM2;
    this.surgeAmpM = maxSurgeHead(v0, closureTimeS, P.penstockLengthM, P.waveSpeedMs);
    this.surgePeakM = this.surgeAmpM;
    this.surgeT = 0; this.surgeTc = closureTimeS;
    this._surgeArmed = false;
    this._event('SURGE', '水撃ピーク水頭上昇 ' + this.surgeAmpM.toFixed(0) + 'm (閉鎖 ' + closureTimeS + 's, Tr=' + P.waveRoundTripS.toFixed(2) + 's)');
  };

  // ---- 1サブステップ ----
  var SYNC_RPM = PLANT.ratedSpeedRpm * 1.0008;   // 並列前の目標回転: 系統よりわずかに速くし、位相がゆっくり回って合う所を作る(60.05 Hz)
  HydroSim.prototype._substep = function (dt) {
    this.t += dt;
    this._pvStep(dt); this._valveSeqStep();
    var P = PLANT, k;
    if (this.uRun.filter(Boolean).length !== this.unitsOnline) for (k = 0; k < P.units; k++) this.uRun[k] = k < this.unitsOnline;   // 古い保存
    if (!this.uF) this.uF = this.uRun.map(Number);
    for (k = 0; k < P.units; k++) this.uF[k] = this.synchronized && this.mode !== 'standby' ? clamp(+!!this.uRun[k], this.uF[k] - dt / 8, this.uF[k] + dt / 8) : +!!this.uRun[k];
    this.gatePos += clamp(this.gateCmd - this.gatePos, -dt / 120, dt / 120);
    // 5・6号の可変速: 揚水の入力は回転の約 3 乗。回転のすべり(励磁の周波数)が指令へ約 6 秒で動く
    for (k = 0; k < 2; k++) this.dfimMW[k] += (this.dfimSet[k] - this.dfimMW[k]) * (1 - Math.exp(-dt / 6));
    var Hgross = this._grossHead();

    // ===== ガバナ (発電モード, 系統接続時): 出力指令 + 速度調定率 (ドループ) =====
    if (this.mode === 'generate' && this.govAuto && this.synchronized) {
      // 負荷上げ・下げ率の制限: 出力指令は 定格の 0.5 %/s (30%/分、約 10 MW/s) で目標へ近づける。
      // 2026-12-20: 1%/s (60%/分) から変更。NREL/USAID (2020) 4.1 節: 水力の負荷変化率は 10〜30%/分
      if (this._loadRef == null) this._loadRef = this.grossMW;
      var dRef = this.loadHold ? 0 : P.ratedGrossMW * 0.005 * dt;
      this._loadRef += clamp(this.powerDemandMW - this._loadRef, -dRef, dRef);
      var err = this._loadRef - this.grossMW;
      this.gvTarget = clamp(this.gvTarget + err * 0.00004 * dt * 10, 0, 1);
      // 積分の巻き上がり防止: 指令はガイドベーン実開度の 3% 先までに抑える
      // (水柱慣性で出力が遅れる間に指令だけ開き続けると、並列直後に出力が大きく行き過ぎる)
      this.gvTarget = clamp(this.gvTarget, this.gv - 0.03, this.gv + 0.03);
    }
    // 孤立時 (負荷遮断後) は速度ガバナ: 定格速度へ戻すよう開度を絞る (一次モデル, PI の P 項 + 調定率)
    if (this.startSeq && this.startSeq.kind === 'gen') {   // 起動中: 速度調定で定格回転へ(起動開度 約 20% から)
      var se = (SYNC_RPM - this.speedRpm) / P.ratedSpeedRpm, sq0 = this.startSeq;
      if (sq0.i == null) sq0.i = 0.02;
      if (Math.abs(se) < 0.05) sq0.i = clamp(sq0.i + se * 0.01 * dt, 0, 0.2);   // 積分: 定格の近くでだけ無負荷の開度を探す(行き過ぎ防止)
      this.gvTarget = clamp(sq0.i + se * 0.4, 0, 0.22);
      if (Math.abs(se) < 0.005) this.startSeq.ok += dt; else this.startSeq.ok = 0;
      if (this.startSeq.ok > 5 && Math.abs(this.syncPhase) < 12) { this.synchronized = true; this.startSeq = null; this._event('SYNC', '発電 自動並列'); }
    }
    if (!(this.mode === 'generate' && this.govAuto && this.synchronized)) this._loadRef = null;
    if (this.isolated && this.mode === 'pump') this.gvTarget = 0;   // 揚水中の遮断: 電動機が切れるのでガイドベーンを全閉して止める (無負荷で回り続けることはできない)
    if (this.isolated && this.mode === 'generate') {
      // 無負荷の開度(積分)+ 回転のずれに比例した分で、定格の回転に落ち着かせる。保護停止の時は全閉のまま
      var speedErr = (SYNC_RPM - this.speedRpm) / P.ratedSpeedRpm;
      if (this.noLoadI == null) this.noLoadI = 0.02;
      if (Math.abs(speedErr) < 0.05) this.noLoadI = clamp(this.noLoadI + speedErr * 0.01 * dt, 0, 0.2);
      this.gvTarget = this.stopAfter ? 0 : clamp(this.noLoadI + speedErr * 0.4, 0, 0.22);
      if (this.stopAfter && (this.gv <= 0.001 || this._uOn() < 0.01) && Math.abs(this.flowM3s) < 1) {
        this.mode = 'standby'; this.isolated = false; this.stopAfter = false; this._event('STOP', '停止 (' + this.tripCause + ')');
      }
    }
    // ===== ガイドベーン駆動 (レート制限) =====
    var gvPrev = this.gv;
    // 同期検定器: 発電機と系統の位相差 [度](−180〜180)
    if (this.synchronized) this.syncPhase = 0;
    else { this.syncPhase += (this.speedRpm / P.ratedSpeedRpm - 1) * P.gridFreqHz * 360 * dt; this.syncPhase -= 360 * Math.round(this.syncPhase / 360); }
    if (this.syncReq) {
      if (this.mode !== 'generate' || !this.isolated) this.syncReq = false;
      else if (Math.abs(this.syncPhase) < 12 && Math.abs(this.speedRpm / P.ratedSpeedRpm - 1) * P.gridFreqHz < 0.3) {
        this.syncReq = false; this.isolated = false; this.synchronized = true; this.govAuto = true; this.gvRatePerS = 1 / 12;
        this._event('SYNC', '再並列');
      }
    }
    var dgvMax = this.gvRatePerS * dt;
    this.gv += clamp(this.gvTarget - this.gv, -dgvMax, dgvMax);
    var gvS = this._fv('gv.stuck'); if (gvS != null) this.gv = gvS; // 故障: ガイドベーンの固着
    // 通常運転中の速い閉鎖でも水撃は発生する: 閉鎖速度から等価閉鎖時間を見積もり、
    // 有意な流量変化があればサージを開始する (負荷遮断イベント以外)
    if (this.gvTarget >= this.gv - 1e-9) this._surgeArmed = true; // 閉鎖中でなければ再アーム
    if (this._surgeArmed && gvPrev - this.gv > 0.02 && this.mode === 'generate' && Math.abs(this.flowM3s) > 50) {
      // 等価閉鎖時間は「閉鎖開始時点の開度 / 閉鎖速度」で見積もる (閉鎖エピソードに1回だけ発生)
      var tcEq = gvPrev / Math.max(this.gvRatePerS, 1e-6);
      if (tcEq < 30) this._startSurge(Math.max(tcEq, 0.1));
    }

    // ===== 流量・出力 (モード別) =====
    var genMW = 0, pumpMW = 0, qSigned = 0;
    if (this.mode === 'generate') {
      var st = this._hydraulics(this.gv, Hgross);
      // 水柱慣性: 流量は水理釣合いへ時定数 (L/(gA) 系, 約2秒) で追随する
      this.flowM3s += (st.q - this.flowM3s) * (1 - Math.exp(-dt / 2.0));
      qSigned = this.flowM3s;
      var stNow = this._hydraulics(this.gv, Hgross);
      stNow.q = this.flowM3s;
      stNow.hLoss = P.lossK * this.flowM3s * this.flowM3s;
      stNow.hNet = Math.max(Hgross - stNow.hLoss, 0);
      genMW = this.isolated && this.gv <= 0.001 && this.flowM3s < 1 ? 0 : this._genPowerMW(stNow);
      // 孤立時は電気負荷なし: 発電出力 (系統への送電) は 0、機械トルクのみが回転数を動かす
      this.mechMW = genMW;
      if (this.isolated || !this.synchronized) genMW = 0;   // 並列前・孤立時は系統へ送らない
    } else if (this.mode === 'pump') {
      var sq = this.startSeq && this.startSeq.kind === 'pump' ? this.startSeq : null;
      this._pbMW = this._pumpBaseMW(Hgross);
      var qP = sq ? 0 : this._pumpFlow(this.gv, Hgross);   // 起動中は水を押し下げているので流れない
      // 電動機が切れた後: 揚程は回転数の 2 乗。落差に勝てなくなる (定格の約 92% 未満) と水を上げられない
      if (this.isolated) { var nr = this.speedRpm / P.ratedSpeedRpm; qP *= clamp((nr * nr - 0.85) / 0.15, 0, 1); }
      this.flowM3s += (-qP - this.flowM3s) * (1 - Math.exp(-dt / 2.5));
      qSigned = this.flowM3s;
      pumpMW = this._pumpInputMW(Math.abs(this.flowM3s), Hgross);
      if (sq) {
        sq.t += dt;
        if (sq.phase === 'sfc') {                           // SFC: 空気中で回すので入力は小さい (1 台 約 8 MW)
          pumpMW = 8 * this.unitsOnline * (this.speedRpm / P.ratedSpeedRpm);
          this.speedRpm = Math.min(P.ratedSpeedRpm, this.speedRpm + P.ratedSpeedRpm / 240 * dt);
          if (this.speedRpm >= P.ratedSpeedRpm) { this.synchronized = true; sq.phase = 'prime'; sq.t = 0; this._event('SYNC', '揚水 並列 (排気・呼び水)'); }
        } else {                                            // 排気・呼び水: 締切運転 (流れはまだ無い)
          pumpMW = 0.3 * P.ratedGrossMW / P.units * this.unitsOnline;
          if (sq.t > 30) { this.startSeq = null; this.gvTarget = 0.9; this._event('PUMP', '揚水 開始 (ガイドベーン 開)'); }
        }
      }
      if (this.isolated) {
        pumpMW = 0;   // 系統から切れているので電力は入らない
        if (this.gv <= 0.001) { this.mode = 'standby'; this.isolated = false; this.rotDir = -1; this._event('STOP', '揚水 停止 (遮断後 ガイドベーン 全閉)'); }
      }
      this.mechMW = -pumpMW;
    } else {
      // 停止: ガイドベーンが閉じ切るまでは水が流れ、出力も残る(固着や入口弁の開きっ放しでは止まらない)
      var hs = this.rotDir > 0 && this.gv > 0.001 ? this._hydraulics(this.gv, Hgross) : { q: 0, hNet: 0 };
      this.flowM3s += (hs.q - this.flowM3s) * (1 - Math.exp(-dt / 2.0));
      qSigned = this.flowM3s;
      this.mechMW = 0;
      if (this.synchronized) {
        hs.q = Math.max(this.flowM3s, 0); hs.hLoss = P.lossK * hs.q * hs.q; hs.hNet = Math.max(Hgross - hs.hLoss, 0);
        genMW = this.mechMW = this._genPowerMW(hs);
        if (genMW < 0.01 * P.ratedGrossMW) { this.synchronized = false; genMW = 0; this._event('MODE', '解列'); }
      }
    }
    this.grossMW = genMW; this.pumpInputMW = pumpMW;

    // ===== 水収支: 池体積は流量の積分そのもの (残差監視つき) =====
    var dV = -qSigned * dt; // 発電で上池は減る
    var upPrev = this.upperVolumeM3, lowPrev = this.lowerVolumeM3;
    this.upperVolumeM3 = clamp(this.upperVolumeM3 + dV, 0, P.usableVolumeM3 * 1.1);
    this.lowerVolumeM3 = clamp(this.lowerVolumeM3 - dV, -LOWER_DEAD, P.usableVolumeM3 * 1.05);
    // ===== 上池の越流と堤体の決壊 (タウムソーク 2005 型) =====
    // 満水位 (有効容量の上端) の上に余裕高 約 0.5 m (水面積から 2% の容量) をとり、それを越えた水は堤体を越えて流れ出る (池には戻らない)。
    // タウムソークでは水位計の指示が低く出て揚水が止まらず、越流が続いて約 6 分で堤体が崩れ、上池の水は約 25 分で流れ出た。
    var crestV = P.usableVolumeM3 * 1.02;
    if (this.overtopS == null) { this.overtopS = 0; this.spillM3 = 0; this.damBreach = false; }
    if (this.upperVolumeM3 > crestV) {
      var sp = this.upperVolumeM3 - crestV;
      this.upperVolumeM3 = crestV; this.totalVolumeM3 -= sp; this.spillM3 += sp;
      if (this.overtopS === 0) this._event('OVERTOP', '上池 越流 (堤体を越えて水が流れ出ている)');
      this.overtopS += dt;
    }
    if (!this.damBreach && this.overtopS > 360) {
      this.damBreach = true;
      this._event('DAM_BREACH', '上池 堤体決壊 (越流の継続による侵食)');
      if (this.mode !== 'standby' && !this.isolated) this.commandTrip('上池 堤体決壊');
    }
    if (this.damBreach && this.upperVolumeM3 > 0) {
      var out = Math.min(this.upperVolumeM3, P.usableVolumeM3 / 1500 * dt);
      this.upperVolumeM3 -= out; this.totalVolumeM3 -= out; this.spillM3 += out;
    }
    // ===== 推奨外の運転帯 (振動領域) の積み重ねによる上蓋ボルトの疲労と破損 (サヤノ・シュシェンスカヤ 2009 型) =====
    // サヤノ 2号機は推奨外の帯 (265〜570 MW) を出力調整で何度も通り、振動が他号機の 4 倍超 (0.84 mm) に増え、
    // 上蓋のボルト 49 本中 41 本に疲労き裂が入っていた。帯に入った直後にボルトが切れ、上蓋と回転体が水圧で持ち上がり、
    // 発電所内が浸水。電源を失って取水ゲートの自動閉は働かず、手動で約 25 分かけて閉めた。
    // 疲労の進み方 (脈動指標 1.0 で約 1 時間で破損) は、実機の数年分を縮めた推定。
    if (this.coverFatigue == null) { this.coverFatigue = 0; this.coverFail = false; this.floodM3 = 0; this._fatMsg = 0; }
    var rz = this.currentRough || 0;
    if (!this.coverFail && this.mode === 'generate' && this.synchronized && rz > 0.5) {
      this.coverFatigue = Math.min(1, this.coverFatigue + dt * (rz - 0.5) * 2 / 3600);
      if (this._fatMsg < 1 && this.coverFatigue >= 0.3) { this._fatMsg = 1; this._event('VIB', '水車 振動 増大 (推奨外の運転帯での運転が続いている)'); }
      if (this._fatMsg < 2 && this.coverFatigue >= 0.6) { this._fatMsg = 2; this._event('VIB', '水車 振動 規定値超過 (上蓋の取付ボルトに疲労のおそれ。推奨外の帯を避けること)'); }
      if (this.coverFatigue >= 1) {
        this.coverFail = true;
        this._event('COVER_FAIL', '水車 上蓋 破損 (取付ボルト 疲労破断): 発電所内 浸水、所内電源喪失。入口弁の自動閉が働かない。入口弁を手動で閉めること');
        if (!this.isolated) this.commandTrip('上蓋 破損');
      }
    }
    if (this.coverFail) {
      var nOpen = 0; for (k = 1; k <= P.units; k++) nOpen += this.pvF('iv' + k);   // 開いている入口弁から噴き出す
      var qf = Math.min(this.upperVolumeM3, 256 * nOpen / P.units * VF(this.gatePos) * dt);
      this.upperVolumeM3 -= qf; this.totalVolumeM3 -= qf; this.floodM3 += qf;
    }
    // 上池水位 高高: 揚水を自動で止める。止めるのは水位計の指示 (計器故障で低く出ると止まらない)
    if (this.mode === 'pump' && !this.isolated && this.synchronized && !this.damBreach &&
        this._fInd('upperLevel', this.upperVolumeM3 / P.usableVolumeM3) > 0.99) {
      this._event('UPPER_HH', '上池水位 高高: 揚水 自動停止');
      this.commandTrip('上池水位 高高');
    }
    // 池の水が無くなる前に止める(上池は水位計の指示)。水位計の誤りで止まらなくても、水が無ければ下の「水が来ない」で止まる
    if (this.mode === 'generate' && this.synchronized && !this.damBreach && this._fInd('upperLevel', this.upperVolumeM3 / P.usableVolumeM3) < 0.01) {
      this._event('UPPER_LL', '上池水位 低低: 発電 自動停止'); this.commandTrip('上池水位 低低');
    }
    // 下池は、有効水位の下端より 5 %(約 1.3 m)下で止める。取水口が水面に近づき、空気を吸い込むため
    if (this.mode === 'pump' && !this.isolated && this.synchronized && this.lowerVolumeM3 / P.usableVolumeM3 < -0.05) {
      this._event('LOWER_LL', '下池水位 低低: 揚水 自動停止'); this.commandTrip('下池水位 低低');
    }
    // 水が来ない台(入口弁・吸出し管ゲート・取水ゲートが閉、または池が空): 並列したままでは電動機になって空回りするので、逆電力の保護で 5 秒後に止める
    if (this.mode !== 'standby' && this.synchronized && !(this.startSeq && this.startSeq.kind === 'pump')) {
      var srcF = this._srcF();
      for (k = 0; k < P.units && this.mode !== 'standby'; k++) {
        this.noWaterS[k] = this.uRun[k] && this._uWater(k) * srcF < 0.05 ? this.noWaterS[k] + dt : 0;
        if (this.noWaterS[k] > 5) { this._event('NO_WATER', (k + 1) + '号 停止 (水が来ない: 逆電力)'); this.setUnit(k, false); }
      }
    }
    // 保護(インターロック盤で「使用」の時だけ)
    if (this.prot && this.prot.overspd && this.rotDir > 0 && this.tripCause !== '過速度' && this.speedRpm > P.ratedSpeedRpm * 1.35) {
      this._event('OVERSPD_TRIP', '過速度 (486 rpm): 緊急停止・入口弁 閉'); this.commandTrip('過速度', true);
    }
    var cvM = this.currentCavitation ? this.currentCavitation.margin : 9;
    this.cavS = this.mode === 'generate' && this.synchronized && Math.abs(this.flowM3s) > 10 && cvM < 1.0 ? this.cavS + dt : 0;
    if (this.prot && this.prot.cav && this.mode === 'generate' && this.synchronized && (this.coverFatigue >= 0.6 || this.cavS > 60)) {
      this._event('VIB_TRIP', this.cavS > 60 ? 'キャビテーション 継続: 保護停止' : '水車 振動 規定値超過: 保護停止'); this.commandTrip(this.cavS > 60 ? 'キャビテーション' : '振動 高');
    }
    this.volumeResidualM3 = (this.upperVolumeM3 + this.lowerVolumeM3) - this.totalVolumeM3;
    // エネルギー積算 (往復効率はこの積算の比として出る)
    if (genMW > 0) this.energyGenMWh += genMW * dt / 3600;
    if (pumpMW > 0) this.energyPumpMWh += pumpMW * dt / 3600;

    // ===== 水撃サージの時間発展: 反射波の減衰振動 (周期 4L/a, 摩擦で減衰) =====
    if (this.surgeT < 60) {
      this.surgeT += dt;
      var period = 4 * P.penstockLengthM / P.waveSpeedMs;
      // 閉じ始めてから反射波が戻る (2L/a) までに水頭が上がり、その後は回転が上がって水車が水を通しにくくなるので下がっていく。閉じ終わった後は行き来する波が減っていく (Michaud)
      var tc = Math.max(this.surgeTc || 4, P.waveRoundTripS), ta = this.surgeT - tc;
      this.surgeHeadM = this.surgeAmpM * (ta < 0 ? Math.min(1, this.surgeT / P.waveRoundTripS) * (0.2 + 0.8 * Math.exp(-Math.max(0, this.surgeT - P.waveRoundTripS) / (0.08 * tc))) : 0.2 * Math.cos(2 * Math.PI * ta / period) * Math.exp(-ta / 6));
      // 圧力上昇は有効落差を一時的に押し上げる (連成): 流量計算へのフィードバックは
      // 次サブステップの _grossHead には入れず、状態量として公開し回転数側のトルクに効かせる
    } else { this.surgeHeadM *= Math.exp(-dt / 2); }

    // ===== 回転数: GD2 の運動方程式 (系統接続時は拘束、孤立時は自由) =====
    if (this.synchronized) {
      this.speedRpm = P.ratedSpeedRpm;
    } else if (this.startSeq && this.startSeq.kind === 'pump') {
      /* SFC が回している (上で昇速済み) */
    } else if (this.mode !== 'standby' || Math.abs(this.flowM3s) > 0.5) {
      // トルク・慣性とも 1 台あたりで考える(流量は運転中の台で割る)
      // 単位系 (pu): 2H dω/dt = Pm - Pe - Ploss。Pm は流量比と速度特性 (暴走でトルク消滅) から。
      var omegaPu = this.speedRpm / P.ratedSpeedRpm;
      var flowPu = clamp(Math.abs(this.flowM3s) / (P.qGenRatedTotalM3s * Math.max(this.unitsOnline, 1) / P.units), 0, 1.2);
      var fwd = this.mode === 'generate' || (this.mode === 'standby' && this.rotDir > 0);
      var pmPu = fwd ? flowPu * clamp(1 - (omegaPu - 1) / 0.45, 0, 1.3) : -0.8 * flowPu;
      // 水撃で上がった水頭はトルクを押し上げる。回転が上がると水車を通る水が減るので、上がり分は水頭の比より小さい
      if (fwd) pmPu *= (1 + this.surgeHeadM / Math.max(Hgross, 1) * 0.25);
      var pePu = this.isolated ? 0 : (this.mode === 'pump' ? 0.85 * flowPu : 0);
      // 風損・軸受摩擦損 (定格回転数で 約2.5%): 負荷遮断後にガイドベーン全閉すると緩やかに減速する
      var lossPu = 0.025 * omegaPu * omegaPu;
      var domega = (pmPu - pePu - lossPu) / (2 * P.inertiaHSec) * dt;
      this.speedRpm = clamp(P.ratedSpeedRpm * (omegaPu + domega), 0, P.ratedSpeedRpm * 1.6);
    }
    if (this.mode === 'standby' && !this.synchronized && Math.abs(this.flowM3s) <= 0.5) {
      // 惰性で回り下がり (風損)、定格の 25% 以下でブレーキ (約 1 分で停止)
      var tauStop = this.speedRpm > P.ratedSpeedRpm * 0.25 ? 150 : 20;
      this.speedRpm += (0 - this.speedRpm) * (1 - Math.exp(-dt / tauStop));
      if (this.speedRpm < 0.5) this.speedRpm = 0;
    }

    // ===== アラーム =====
    var upperFrac = this.upperVolumeM3 / P.usableVolumeM3;
    this._alarm('UPPER_LOW', upperFrac < 0.03, '上池水位低 (空転域)');
    this._alarm('UPPER_HIGH', upperFrac > 0.97, '上池水位高 (越流域)');
    this._alarm('OVERTOP', upperFrac > 1.019 || !!this.damBreach, this.damBreach ? '上池 堤体決壊' : '上池 越流');
    this._alarm('SURGE_HIGH', this.surgeHeadM > 0.35 * Hgross, '水撃圧力上昇大');
    var stC = this._hydraulics(this.gv, Hgross);
    var qNowAbs = Math.abs(this.flowM3s);
    var hLossNow = P.lossK * qNowAbs * qNowAbs;
    var hHeadNow = this.mode === 'pump' || this.flowM3s < 0 ? (Hgross + hLossNow) : Math.max(Hgross - hLossNow, 0);
    var qUnitNow = qNowAbs / Math.max(this._uOn(), 0.05);
    var cav = cavitationMargin(qUnitNow, Math.max(stC.hNet, 1), this.speedRpm / P.ratedSpeedRpm);
    this._alarm('CAVITATION', this.mode === 'generate' && qNowAbs > 10 && cav.margin < 1.0, 'キャビテーション指標 余裕なし');
    this._alarm('VIB_HI', (this.coverFatigue || 0) >= 0.6 && (this.currentRough || 0) > 0.3 || !!this.coverFail, this.coverFail ? '水車 上蓋 破損・浸水' : '水車 振動高');
    this._alarm('OVERSPEED', this.speedRpm > P.ratedSpeedRpm * 1.12, '過速度');
    this.currentCavitation = cav;
    var qEta = this.mode === 'generate' ? stC.q : this.mode === 'standby' && this.rotDir > 0 ? qNowAbs : 0;   // 停止の途中も、水が流れている間は水車は仕事をしている
    this.currentEta = qEta > 0.5
      ? turbineEta((qEta / Math.max(this._uOn(), 0.05)) / (P.qGenRatedTotalM3s / P.units), stC.hNet / P.designHeadM, this.speedRpm / P.ratedSpeedRpm)
      : (this.mode === 'pump' ? pumpEta((qNowAbs / Math.max(this._uOn(), 0.05)) / (P.qPumpRatedTotalM3s / P.units)) : 0);
    this.currentRough = qEta > 0.5
      ? roughZoneIndex((qEta / Math.max(this._uOn(), 0.05)) / (P.qGenRatedTotalM3s / P.units), stC.hNet / P.designHeadM, this.speedRpm / P.ratedSpeedRpm) : 0;
    this.currentHead = { gross: Hgross, loss: hLossNow, net: hHeadNow };
  };

  HydroSim.prototype.step = function (dtReal, timeScale) {
    var scale = (timeScale === undefined || timeScale === null) ? 1 : timeScale;
    var dtSim = Math.max(0, dtReal) * scale;
    if (dtSim === 0) return this.getState();
    // サージ振動 (周期 約2.5秒) を解像するため、サージ中は刻みを細かくする
    var maxDt = this.surgeT < 16 ? 0.02 : 0.25;
    var steps = Math.min(Math.ceil(dtSim / maxDt), 2000000);
    var h = dtSim / steps;
    for (var i = 0; i < steps; i++) this._substep(h);
    // 給気 (圧縮空気) を切ったまま運転を続けると調速機の空気圧が保てず、約 2 分でその系統は停止する
    for (var j = 0; j < 3; j++) {
      if (!this.airOn[j] && this._sysUnits(j) > 0 && this.mode !== 'standby') {
        this.airTimer[j] += dtSim;
        if (this.airTimer[j] > 120) {
          this._event('AIR_TRIP', (j + 1) + ' 系統 給気なし運転の限界 (調速機圧低下) で停止');
          for (var ju = j * 2 + 1; ju >= j * 2; ju--) if (this.uRun[ju] && this.mode !== 'standby') this.setUnit(ju, false);
          this.airTimer[j] = 0;
        }
      } else this.airTimer[j] = 0;
    }
    return this.getState();
  };

  // 流量・出力の 1 台ずつの分け前(合計 1)
  HydroSim.prototype._shares = function () {
    var a = [], s = 0, k; for (k = 0; k < PLANT.units; k++) { a[k] = this._uFr(k) * this._uWater(k) * this._uWeight(k); s += a[k]; }
    return a.map(function (v) { return s > 1e-6 ? v / s : 0; });
  };
  HydroSim.prototype.getState = function () {
    var P = PLANT;
    var aux = this.grossMW * P.auxRateRated;
    var rtEff = this.energyPumpMWh > 1 ? this.energyGenMWh / this.energyPumpMWh : null;
    return {
      t: this.t, plantId: P.id, icId: this.ic.id, mode: this.mode,
      unitsOnline: this.unitsOnline, guideVane: this.gv, guideVaneTarget: this.gvTarget,
      unitRun: this.uRun.map(function (b) { return !!b; }), unitShare: this._shares(),
      gatePos: this.gatePos, dfimMW: this.dfimMW.slice(), syncPhaseDeg: this.syncPhase, syncReq: !!this.syncReq, tripCause: this.tripCause || '', stopping: !!this.stopAfter, loadHold: !!this.loadHold,
      valvePos: [0, 1, 2].map(function (i) { return (this.pvPos('iv' + (i * 2 + 1)) + this.pvPos('iv' + (i * 2 + 2))) / 2; }, this),
      airOn: this.airOn.slice(), valveOpen: [this.valveOpenAt(0), this.valveOpenAt(1), this.valveOpenAt(2)],
      flowM3s: this.flowM3s,
      grossHeadM: this.currentHead ? this.currentHead.gross : this._grossHead(),
      headLossM: this.currentHead ? this.currentHead.loss : 0,
      netHeadM: this.currentHead ? this.currentHead.net : 0,
      surgeHeadM: this.surgeHeadM, surgePeakM: this.surgePeakM,
      upperVolumeM3: this.upperVolumeM3, lowerVolumeM3: this.lowerVolumeM3, damBreach: !!this.damBreach, spillM3: this.spillM3 || 0,
      coverFatigue: this.coverFatigue || 0, coverFail: !!this.coverFail, floodM3: this.floodM3 || 0,
      turbineVibMm: this.rotDir > 0 && this.mode !== 'pump' ? 0.15 * (1 + 3 * (this.coverFatigue || 0)) * (0.4 * clamp(this.speedRpm / P.ratedSpeedRpm, 0, 1.5) + (this.currentRough || 0)) : 0,
      upperLevelFrac: this.upperVolumeM3 / P.usableVolumeM3,
      lowerLevelFrac: Math.max(0, this.lowerVolumeM3 / P.usableVolumeM3),
      volumeResidualM3: this.volumeResidualM3,
      speedRpm: this.speedRpm, synchronized: this.synchronized, isolated: this.isolated, rotDir: this.rotDir, starting: this.startSeq ? (this.startSeq.kind === 'pump' ? 'pump-' + this.startSeq.phase : 'gen') : '',
      grossMW: this.grossMW, netMW: Math.max(0, this.grossMW - aux), auxMW: aux,
      pumpInputMW: this.pumpInputMW,
      plantEfficiency: this.grossMW > 1 ? this.grossMW / (RHO * G * Math.max(this.flowM3s, 0) * (this.currentHead ? this.currentHead.gross : 1) / 1e6) : 0,
      turbineEta: this.currentEta || 0, roughZoneIndex: this.currentRough || 0,
      cavitation: this.currentCavitation || null,
      energyGenMWh: this.energyGenMWh, energyPumpMWh: this.energyPumpMWh,
      roundTripEfficiency: rtEff,
      pv: this.pvSnap ? this.pvSnap() : {}, unitsWater: this._uOn(),
      waveSpeedMs: P.waveSpeedMs, waveRoundTripS: P.waveRoundTripS,
      alarms: this.alarms.slice(), events: this.events.slice(-50)
    };
  };

  // 配管操作の盤の弁 (揚水発電所の 1 台ずつの主機入口弁(ロータリー弁)・その前後の圧力を釣り合わせるバイパス弁・吸出し管ゲート)。
  // 入口弁は前後の圧力が釣り合ってから開く (バイパス弁を全開にしてから)。吸出し管ゲートは入口弁を閉めてからでないと閉まらない。
  var PPV = global.PPValves || (typeof require === 'function' ? require('./pipe-valves.js') : null);
  var VSPEC = {};
  for (var vk = 1; vk <= PLANT.units; vk++) (function (k) {
    var headDp = function () {
      if (this.pvPos('byp' + k) >= 0.95 || this.pvPos('iv' + k) > 0.1) return 0;
      var hg = (this.currentHead && this.currentHead.gross != null) ? this.currentHead.gross : (this._grossHead ? this._grossHead() : PLANT.grossHeadRatedM);
      return Math.max(0, hg + (this.surgeHeadM || 0));
    };
    VSPEC['byp' + k] = { open: 20, close: 20, def: 0, cold: 0, pwr: 'DC', label: k + '号 バイパス弁', dp: headDp, dpUnit: 'm' };
    VSPEC['iv' + k] = { open: 60, close: 45, cold: 0, pwr: 'DC', label: k + '号 入口弁', dp: headDp, dpUnit: 'm', lock: function (open) {
      if (open && this.pvPos('byp' + k) < 0.99) return k + '号 入口弁: バイパス弁が全開でない (前後水圧差 ' + headDp.call(this).toFixed(0) + ' m)';
      if (open && this.pvPos('dg' + k) < 0.99) return k + '号 入口弁: 吸出し管ゲートが全開でない';
      return null; } };
    VSPEC['dg' + k] = { open: 120, close: 120, cold: 0, pwr: 'DC', label: k + '号 吸出し管ゲート', lock: function (open) {
      if (!open && this.pvPos('iv' + k) > 0.01) return k + '号 吸出し管ゲート: 入口弁が全閉でない';
      return null; } };
  })(vk);
  PPV.install(HydroSim.prototype, VSPEC, {
    dcLost: function () { return !!this.dcLost; }
  });
  var PPSF = global.PPSFaults || (typeof require === 'function' ? require('./faults.js') : null);
  PPSF.install(HydroSim.prototype, {
    channels: { power: ['grossMW', 'netMW'], speed: ['speedRpm'], head: ['netHeadM'], upperLevel: ['upperLevelFrac'],
      flow: ['flowM3s'], guideVane: ['guideVane'] },
    capture: { 'gv.stuck': function () { return this.gv; } },
    onInject: function (e) {
      if (e.type !== 'unit.trip') return;
      // 1 台の遮断器が開き、その台のガイドベーンが 6 秒で閉じる。同じ水圧管のもう 1 台との分だけ水撃が出る
      var P = PLANT, tk = (e.target || 1) - 1, was = this.uRun[tk], before = this.unitsOnline;
      this._event('UNIT_TRIP', '発電電動機 ' + (tk + 1) + ' 号 トリップ');
      if (!was) return;
      if (before <= 1 && this.mode !== 'standby') { this.commandTrip('号機 保護トリップ'); return; }
      if (this.mode === 'generate' && Math.abs(this.flowM3s) > 1) {
        this._startSurge(6);
        this.surgeAmpM *= Math.min(1 / (P.units / P.penstockCount), 1); this.surgePeakM = this.surgeAmpM;
      }
      this.uRun[tk] = false; this._uCount();
    },
    types: ['sensor', 'unit.trip', 'gv.stuck', 'valve.actuator', 'valve.leak', 'valve.sticky', 'valve.stuck']
  });

  function createHydroSimulator(icId) {
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new HydroSim(ic);
  }

  var helpers = {
    waveSpeed: waveSpeed, joukowskyPa: joukowskyPa, joukowskyHead: joukowskyHead,
    maxSurgeHead: maxSurgeHead, turbineEta: turbineEta, pumpEta: pumpEta,
    roughZoneIndex: roughZoneIndex, specificSpeedQ: specificSpeedQ,
    cavitationMargin: cavitationMargin, RHO: RHO, G: G, K_WATER: K_WATER
  };
  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(HydroSim.prototype).forEach(function (k) {
    var f = HydroSim.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    HydroSim.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createHydroSimulator: createHydroSimulator, PLANT: PLANT,
              INITIAL_CONDITIONS: INITIAL_CONDITIONS, HydroSim: HydroSim, helpers: helpers };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSimHydro = api;
})(typeof window !== 'undefined' ? window : globalThis);
