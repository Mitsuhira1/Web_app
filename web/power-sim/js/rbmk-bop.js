/*
 * power-sim / 1号機 RBMK-1000 の「発電所の残りの系統」(BOP: balance of plant)
 * 燃料(燃焼・運転中の交換)・主循環ポンプの弁・給水と復水・復水器・主蒸気ダンプ・
 * タービンと発電機・ECCS・停止時冷却・炉ドレン・HEPA・故障と修理・収支 を計算する。
 * 炉と分離器は engine.js が計算し、ここは sim.ext を通して影響を与える。
 * 純 JavaScript・依存なし。ブラウザ (window.RbmkBOP) と Node (module.exports) の両対応。
 * 元の作品(SimGenics rxmodel)の考え方を参考にしたオリジナル実装。数値はゲーム用の簡略値。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, target, dt, tau) { return v + (target - v) * (1 - Math.exp(-dt / tau)); }

  var F = 5800;            // 定格の蒸気量・給水量 [t/h]
  var GRID_N = 20;         // 炉心の格子 (1 マス = 燃料チャンネル数本の群)
  var B_LIMIT = 22;        // 燃焼度の上限 [MWd/kg]
  var BURN_PER_HOUR = 0.1; // 定格出力で 1 時間に増える平均燃焼度 [MWd/kg] (ゲーム用に速い)
  var PRICE = { sale: 10, fuel: 800, storage: 300, self: 150, contractor: 1200, regen: 120, water: 0.02 }; // 千円(盤には ¥ で円単位に直して出す)
  var ROLES = {
    // ひとりの運転はいつも op(メニューで立場を選ばなくなった)。設定(歯車)の「故障 起きる」の時は、模擬時間 2 時間に 1 回ほど機器が壊れる
    op:      { budget: 50000, faultsPerHour: 0.5 },
    shift:   { budget: 40000, faultsPerHour: 0.5 },
    chief:   { budget: 30000, faultsPerHour: 1 },
    manager: { budget: 20000, faultsPerHour: 2 }
  };
  var HOLDS = [750, 1500, 2250, 3000];
  // 保持点を上げてよい車室温度 [℃]。冷えたタービンは 750 rpm で暖機し、車室が温まり伸び差が落ち着いてから上げる(タービン監視装置の昇速許可)
  var HOLD_TMIN = { 750: 0, 1500: 150, 2250: 180, 3000: 200 };
  var HOLD_DEXP_MAX = 2.0;   // これより伸び差が大きい間は上げない(警報 2.2・トリップ 3)
  var RATES = [0, 100, 300, 600]; // 回転数を上げる速さ [rpm/分]

  // 修理の一覧に出す設備 (ポンプ類は現場報告だけ)
  var EQUIP = {
    disk: '復水器 破裂板', vp: '空気抽出器', sdc1: '停止時冷却 熱交換器 1', sdc2: '停止時冷却 熱交換器 2',
    hepa: 'HEPA フィルタ', cg: 'カバーガス 循環機', tube: '復水器 細管', eccsd: 'ECCS ディーゼル', chan: '燃料チャンネル 破損', gen: '発電機',
    brg: 'タービン 軸受', tgear: 'ターニング装置', sv: '分離器・主蒸気 安全弁',
    grid: '所内電源', pipe: '冷却材・主蒸気 配管', rod: '制御棒 駆動装置'
  };
  var REPAIR_LIST = ['disk', 'vp', 'sdc1', 'sdc2', 'hepa', 'cg', 'tube', 'eccsd', 'chan', 'gen', 'brg', 'tgear'];
  /* 修理にかかる時間(模擬の秒)。運転員は作業依頼を出すだけで、直すのは保修(2026-12-12 ユーザーの指示「明らかにゲーム」。
   * 前の「自分で直す(安い・遅い・失敗あり)/業者に頼む(高い・速い)」の 2 択はやめた。fix-self/fix-con は古い保存・試験のために残す) */
  var REPAIR_T = { disk: 2400, vp: 1800, sdc1: 3600, sdc2: 3600, hepa: 1200, cg: 2400, tube: 3600, eccsd: 3600, chan: 7200, gen: 7200, brg: 7200, tgear: 3600, sv: 3600, grid: 4500, pipe: 14400, rod: 3600,
    mcp: 3600, fw: 2400, cp: 1800, cw: 1800, mu: 1200 };
  function repairT(eq) { return String(eq).slice(0, 2) === 'v-' ? 5400 : REPAIR_T[eq] || REPAIR_T[String(eq).replace(/\d+$/, '')] || 2400; }
  /* インターロック(局所出力タブ 65-01。2026-12-11 ユーザーの指示「安全装置を解除できるようにして。じゃないと壊れる意味がない。1 か所に集約」)。
   * 除外(true)にすると、その保護は止めなくなる。止めなかった結果は物理の計算どおりに出る(壊れる)。
   * 物理的にできない物(所内蒸気が無い・制御油が無い・故障中・出口弁が開いたままの起動など)は除外の対象にしない。
   * 自動 AZ は rx.ascram(false = 除外)。 */
  var BYP_NAME = { ascram: '自動 AZ', rodblk: '制御棒 引抜阻止', mcp: '主循環ポンプ 起動阻止', fp: '給水ポンプ 保護', cp: '復水ポンプ 保護',
    vactrip: '真空 低 トリップ', tgreset: 'TG 復帰 阻止', hold: '保持 解除 阻止', dump: '主蒸気ダンプ 開 阻止', tgear: 'ターニング 投入 阻止', sync: '同期 投入 阻止', lube: '潤滑油 保護' };
  var BYPASS = ['rodblk', 'mcp', 'fp', 'cp', 'vactrip', 'tgreset', 'hold', 'dump', 'tgear', 'sync', 'lube'];

  // 計装空気の計算は 2〜9 号機と同じ物 (js/plants/pipe-valves.js)。画面では後から読むので、使う時に取り出す
  function PV() { return (typeof window !== 'undefined' && window.PPValves) || (typeof require === 'function' ? require('./plants/pipe-valves.js') : null); }
  // 空気作動弁 (AOV)。空気が切れると、主蒸気隔離弁は閉まり、ドレン弁とミニマムフロー弁は開く (タービンへの水の流れ込み・ポンプの締切を防ぐ側)
  var AOV = { msiv: 0, msdrn: 1, fwmfv: 1 };
  // 配管操作で動かす弁の名前 (id は js/rbmk-pipe.js と同じ)
  var VALVE_NM = { msiv: '主蒸気隔離弁', msbyp: '主蒸気 暖管バイパス弁', msdrn: '主蒸気管 ドレン弁', fwmfv: '給水 ミニマムフロー弁', fwvent: '給水母管 ベント弁', fwiso: '給水隔離弁', vb: '復水器 真空破壊弁', einj: 'ECCS 注入弁' };
  function valveName(id) {
    if (VALVE_NM[id]) return VALVE_NM[id];
    var m = /^(sv|dv|fi|fo|si|so|ei|eo|co|wo|pol)(\d)$/.exec(id || ''), n;
    if (!m) return '';
    n = +m[2] + 1;
    if (m[1] === 'co') return '復水ポンプ КЭН-' + n + ' 吐出弁';
    if (m[1] === 'wo') return '循環水ポンプ CW-' + n + ' 吐出弁';
    if (m[1] === 'pol') return '脱塩器 ' + (n === 1 ? 'A' : 'B') + ' 入口弁';
    if (m[1] === 'sv' || m[1] === 'dv') return '主循環ポンプ P-' + n + (m[1] === 'sv' ? ' 入口弁' : ' 出口弁');
    if (m[1] === 'fi' || m[1] === 'fo') return '給水ポンプ ' + n + (m[1] === 'fi' ? ' 入口弁' : ' 出口弁');
    if (m[1] === 'ei' || m[1] === 'eo') return 'ECCS ポンプ P-' + n + (m[1] === 'ei' ? ' 吸込弁' : ' 吐出弁');
    return '停止時冷却 ループ ' + n + (m[1] === 'si' ? ' 入口弁' : ' 出口弁');
  }
  // 操作の名前 (data-act) → [弁の id, 開/閉/停止]。弁の操作でなければ null
  function actValve(a) {
    var m;
    if ((m = /^(mcp|fw|sdc|eccs)-(in|out)-(open|close|stop)-(\d)$/.exec(a))) return [({ mcp: ['sv', 'dv'], fw: ['fi', 'fo'], sdc: ['si', 'so'], eccs: ['ei', 'eo'] })[m[1]][m[2] === 'in' ? 0 : 1] + (+m[4] - 1), m[3]];
    if ((m = /^(msbyp|msdrn|fwmfv|fwvent|fwiso|vb|msiv)-(open|close|stop)$/.exec(a))) return [m[1], m[2]];
    if ((m = /^(cp|cw)-out-(open|close|stop)-(\d)$/.exec(a))) return [(m[1] === 'cp' ? 'co' : 'wo') + (+m[3] - 1), m[2]];
    if ((m = /^pol-(use|open|close|stop)-([AB])$/.exec(a))) return ['pol' + (m[2] === 'A' ? 0 : 1), m[1] === 'use' ? 'open' : m[1]];
    if ((m = /^eccs-v-(open|close)$/.exec(a))) return ['einj', m[1]];
    return null;
  }
  function eqName(id) {
    if (EQUIP[id]) return EQUIP[id];
    if (String(id).slice(0, 2) === 'v-') return valveName(id.slice(2)) || id;
    if (String(id).slice(0, 2) === 'c-') return eqName(id.slice(2)) + ' 逆止弁';
    var m = /^(mcp|fw|cp|cw|mu)(\d)$/.exec(id);
    if (!m) return id;
    return ({ mcp: 'P-', fw: 'ПЭН-', cp: 'КЭН-', cw: '循環水 ', mu: '補給 ' })[m[1]] + m[2];
  }

  // 決まった並びの疑似乱数 (炉心の最初の燃焼度に使う。毎回同じ炉心になる)
  function hashRnd(i) { var x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }

  function makeCore() {
    var cells = [], R = GRID_N / 2;
    for (var y = 0; y < GRID_N; y++) for (var x = 0; x < GRID_N; x++) {
      var dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.sqrt(dx * dx + dy * dy);
      if (r > R) continue;
      var rod = (x % 4 === 1 && y % 4 === 1) || (x % 4 === 3 && y % 4 === 3);
      if (rod) continue;
      var w = 0.55 + 0.45 * Math.cos(Math.PI / 2 * (r / R) * 0.95); // 出力の平たん化をした RBMK の半径方向の形
      cells.push({ x: x, y: y, w: w, b: Math.round((2 + hashRnd(x * 31 + y * 7) * 19) * 10) / 10 });
    }
    return cells;
  }
  function kOf(b) { return b < 0 ? 0.7 : 1.3 - 0.03 * b; } // 空のチャンネルは b=-1

  function BOP(sim, icId, opts) {
    opts = opts || {};
    this.sim = sim;
    Object.defineProperty(sim, '_bop', { value: this, enumerable: false, configurable: true, writable: true });   // (保存に入れない) シナリオ (scenario.js) が主循環ポンプの台数・流量を読む
    var hot = icId === 'hot_standby', cold = icId === 'cold_shutdown', low = icId === 'low_power_test';
    this.role = ROLES[opts.role] ? opts.role : 'op';
    this.malfunctions = opts.malfunctions !== false;
    this.fuelFreeze = false;
    var mcpOn = cold ? [0, 0, 0, 0, 0, 0, 0, 0] : (hot ? [1, 1, 0, 0, 1, 1, 0, 0] : (low ? [1, 1, 1, 1, 1, 1, 1, 1] : [1, 1, 1, 0, 1, 1, 1, 0]));
    // 全難易度で冷態停止時は主要弁(吸込・吐出・給水隔離・脱塩器・ECCS・主蒸気系)を初期閉止とする
    this.mcp = mcpOn.map(function (on) {
      var inl = !cold, out = !!on;
      return { inl: inl, out: out, inP: inl ? 1 : 0, outP: out ? 1 : 0, inT: null, outT: null, outClosedRun: 0, prev: !!on };
    });
    var nFw = cold ? 0 : (low || hot ? 1 : 3);
    this.fw = [0, 1, 2, 3, 4].map(function (i) {
      var inl = !cold, out = i < nFw;
      return { run: i < nFw, inl: inl, out: out, inP: inl ? 1 : 0, outP: out ? 1 : 0, inT: null, outT: null, outClosedRun: 0 };
    });
    var nCp = cold ? 0 : (low || hot ? 1 : 2);
    this.cp = [0, 1, 2].map(function (i) { return { run: i < nCp }; });
    this.cw = [0, 1].map(function (i) { return { run: cold ? false : (low ? i < 1 : true) }; });
    this.mu = [{ run: false }, { run: false }];
    this.cst = [0.72, 0.66];
    // 純水製造: 原水をイオン交換樹脂に通して純水を作り、純水タンク(2000 t)に貯める。補給ポンプはここから復水貯蔵タンクへ送る
    this.dw = { run: false, tank: 0.7, cap: 0.85, regen: 0, cond: 0.1 };
    // 冷態(長い停止の後)はホットウェル・脱気器とも水位が低い所から。復水貯蔵タンクから補給して張り込む
    this.hw = { level: cold ? -350 : 0, auto: true, valve: cold ? 0 : 0.35, set: 0, ovf: 0 };
    this.pol = [{ use: !cold, cap: 0.8, regen: 0, vP: cold ? 0 : 1, vT: null }, { use: false, cap: 1, regen: 0, vP: 0, vT: null }];
    this.conductivity = 0.12;
    this.da = { level: cold ? 0.4 : 2.1, press: cold ? 0.10 : 0.69, lvAuto: true, lvValve: cold ? 0 : 0.48, stAuto: true, stValve: cold ? 0 : 0.52, set: 2.1, pset: 0.69, vent: 0, ovf: 0 };
    this.fwiso = { open: !cold, p: cold ? 0 : 1, t: null };   // 給水隔離弁 (配管操作。30 秒で全開 ⇔ 全閉)
    this.msByp = { p: 0, t: null };                           // 主蒸気 均圧・暖管バイパス弁 (15 秒)
    this.msDrn = { p: 0, t: null };                           // 主蒸気管 ドレン弁 (10 秒)
    this.fwMfv = { p: 0, t: null };                           // 給水ポンプ ミニマムフロー再循環弁 (15 秒)
    this.fwVent = { p: 0, t: null };                          // 給水母管 ベント弁 (水張りの空気抜き。10 秒)
    this.fill = PV().fillInit(cold);                          // 給水管に残った空気 (pipe-valves.js の stepFill)
    this.msivOpen = !cold;                                    // 主蒸気隔離弁(app.js と同期)
    var p0Init = sim.drumPressureMPa;
    this.msWarm = { warm: cold ? 0 : 1, pDn: cold ? 0 : p0Init, dp: cold ? p0Init : 0, hammer: 0, tempC: cold ? 35 : 285, _hEvt: false };
    this.lvl = { oneElem: cold || hot, main: !(cold || hot), set: 0 };
    this.eccs = {
      p: [0, 1].map(function () { return { run: false, inl: true, out: true, inP: 1, outP: 1, inT: null, outT: null }; }),
      d: { run: false, rpm: 0, set: 1500, ts: 0, brk: false }, vMode: 'auto', vPos: 0, shock: 0, flow: 0
    };
    this.sdc = [{ run: cold && !hot, inl: cold && !hot, out: cold && !hot, inP: cold && !hot ? 1 : 0, outP: cold && !hot ? 1 : 0, inT: null, outT: null }, { run: false, inl: false, out: false, inP: 0, outP: 0, inT: null, outT: null }];   // 冷態停止は停止時冷却 1 系統で冷やしている (原作の起動手順の前提)
    this.drain = { mode: 'auto', pos: 0, set: 50 };
    this.rx = { pset: cold || hot ? 0 : Math.round(sim.n * 1000) / 10, tcorr: !(cold || hot), ascram: true };
    // 冷態停止(長い停止の後)はインターロックがすべて除外(自動 AZ も切)の所から始める(2026-12-12 ユーザーの指示)。起動の前に使用へ戻す
    this.byp = {}; BYPASS.forEach(function (k) { this.byp[k] = !!cold; }, this);
    this.byp.rodblk = false;   // 制御棒の引抜阻止は、止まっている間も働かせる (冷態で除外のまま始まり、流量 2 % でも棒が引けていた。2026-12-31)
    if (cold) this.rx.ascram = false;
    var p0 = sim.drumPressureMPa;
    // 高温待機: タービンはターニングで回し、グランド蒸気と真空は保ったまま。車室は 2 日で冷えかけ(温態起動)
    this.tb = {
      // auxSt: 所内蒸気(発電所共通の所内蒸気母管)の受入弁。空気抽出器とグランド蒸気の駆動蒸気はここから来る。冷態は閉
      lube: !cold, hyd: !cold, drainOpen: cold || hot, gland: !cold, tgear: hot, auxSt: !cold,
      rpm: cold ? 0 : (hot ? 4 : 3000), rpmRef: cold || hot ? 0 : 3000, hold: cold || hot ? 750 : 3000, rate: 2, auto: !(cold || hot || low), main: !(cold || hot),
      pset: cold ? 7.0 : Math.round(p0 * 20) / 20, pInt: 0, brk: !(cold || hot), phase: 0, vib: hot ? 0.8 : 1.6, dexp: hot ? 0 : 0.6, bearingT: cold ? 30 : (hot ? 40 : 68),
      metalT: cold ? 40 : (hot ? 170 : 280), turned: cold ? 0 : 999, bowed: 0,
      // 発電機の励磁(AVR 自動/手動)・同期検定器・水素・固定子冷却水 (2026-12-15 原作の部品)
      avr: true, exc: cold || hot ? 0 : 4800, syncOn: false, h2: 0.40, statT: cold || hot ? 30 : 45
    };
    this.cond = { vac: cold ? 0 : (hot ? 94 : 96), vp: !cold, vbOpen: !!cold };
    // 最初の計算の前から、主蒸気ダンプが使えるかを今の状態で決めておく(起動直後に表示と操作可否が食い違わないように)
    this.cwN = this.cw.filter(function (c) { return c.run; }).length;
    this.dumpAvail = this.cond.vac > 55 && this.cwN > 0;
    this.dump = { auto: true, set: Math.round((sim.pressureSetMPa + 0.2) * 20) / 20, man: 0 };
    this.gridHz = 50;
    this.hepa = { open: !cold, dp: 0.8, rad: 0.3, byp: false, T: cold ? 20 : 40 };
    // カバーガス: 黒鉛ブロックの隙間を満たすヘリウムと窒素の混合ガス。黒鉛の酸化を防ぎ、黒鉛の熱を燃料チャンネルへ伝える。
    // ヘリウムが多いほど熱がよく伝わり黒鉛は冷える。湿分は燃料チャンネルの漏れを見つける手がかり
    this.cg = { run: true, he: 0.6, tgr: cold ? 40 : (hot ? 280 : Math.round(270 + 361 * sim.thermalFrac)), moist: 0.05, hot: 0 };
    this.cells = makeCore();
    var sw = 0; this.cells.forEach(function (c) { sw += c.w; });
    this.sumW = sw;
    this.wk0 = this._wk();
    this.rzm = { st: 'idle', t: 0, ch: -1, hold: '' };
    this.newStock = 24; this.spent = 318; this.refuelToday = 0;
    this.money = { bal: ROLES[this.role].budget, sales: 0, fuel: 0, storage: 0, repair: 0, regen: 0, water: 0 };
    this.broken = {};
    this.reports = [];
    this.repSeq = 0;
    this.mcpVib = cold ? 0 : 1.8;
    this.peaking = this._peak();
    this.peak0 = this.peaking;
    this.tSinceFault = 0;
    this.msgs = [];
    this.t = 0;
    this._apply();
  }

  BOP.prototype._byp = function (k) { return !!(this.byp && this.byp[k]); };
  BOP.prototype._event = function (msg) {
    if (this.sim && this.sim._event) this.sim._event('BOP', msg);
    this.msgs.push({ t: this.sim ? this.sim.t : 0, msg: msg });
    if (this.msgs.length > 40) this.msgs.shift();
  };

  BOP.prototype._peak = function () {
    var sum = 0, cnt = 0, pk = 0;
    this.cells.forEach(function (c) { sum += c.b < 0 ? 0 : c.w * kOf(c.b); cnt++; });
    this.cells.forEach(function (c) { if (c.b >= 0) pk = Math.max(pk, c.w * kOf(c.b) / (sum / cnt)); });
    return pk;
  };
  BOP.prototype._wk = function () {
    var s = 0, self = this;
    this.cells.forEach(function (c) { s += c.w * kOf(c.b); });
    return s / self.sumW;
  };

  // ---- 故障 ----
  BOP.prototype.breakEq = function (id, what) {
    if (this.broken[id]) return;
    this.broken[id] = true;
    var m = /^(mcp|fw|cp|cw|mu)(\d)$/.exec(id);
    if (m) {
      var i = +m[2] - 1;
      if (m[1] === 'fw') this.fw[i].run = false;
      if (m[1] === 'cp') this.cp[i].run = false;
      if (m[1] === 'cw') this.cw[i].run = false;
      if (m[1] === 'mu') this.mu[i].run = false;
      if (m[1] === 'mcp') this._mcpTrip = (this._mcpTrip || []).concat([i]);
    }
    if (id === 'vp') this.cond.vp = false;
    if (id === 'tgear') this.tb.tgear = false;
    if (id === 'brg' && !this.sim.turbineTripped) this.sim.tripTurbine();
    if (id === 'sdc1') this.sdc[0].run = false;
    if (id === 'sdc2') this.sdc[1].run = false;
    if (id === 'eccsd') this.eccs.d.run = false;
    if (id === 'hepa') this.hepa.dp = Math.max(this.hepa.dp, 2.6);
    if (id === 'chan' && this.sim.injectFault) this.sim.injectFault({ type: 'leak.steam', value: 0.04, id: 'BOP-CHAN' });
    if (id === 'sv' && this.sim.injectFault) this.sim.injectFault({ type: 'leak.steam', value: 0.03, id: 'BOP-SV' });   // 水を吹いた安全弁は座が傷み、閉まりきらずに蒸気が漏れ続ける
    this.reports.unshift({ id: ++this.repSeq, t: this.sim.t, eq: id, what: what || '故障', st: 'new', left: 0, by: '' });
    if (this.reports.length > 12) this.reports.pop();
    this._event(eqName(id) + ' ' + (what || '故障'));
  };
  BOP.prototype._fixDone = function (r) {
    var id = r.eq;
    if (r.by === 'self' && Math.random() < 0.25) {
      r.st = 'new'; r.what = '直らなかった';
      this._event(eqName(id) + ' 直らなかった');
      return;
    }
    r.st = 'done';
    delete this.broken[id];
    if (id.slice(0, 2) === 'v-') this._valveFixed(id.slice(2));
    if (id.slice(0, 2) === 'c-') {   // 逆止弁
      delete this.chk[id.slice(2)];
      this.sim.faultList.slice().forEach(function (e) { if (e.type === 'check.stuck' && String(e.value) === id.slice(2)) this.sim.clearFault(e.id); }, this);
    }
    if (id === 'hepa') this.hepa.dp = 0.4;
    if (id === 'chan' && this.sim.clearFault) this.sim.clearFault('BOP-CHAN');
    if (id === 'sv' && this.sim.clearFault) this.sim.clearFault('BOP-SV');
    if (id === 'disk') this.cond.vac = 0;
    var sim = this.sim;
    if (id === 'grid') sim.clearFaultByType('power.loss');
    if (id === 'pipe') { sim.clearFaultByType('leak.coolant'); sim.faultList.slice().forEach(function (e) { if (e.type === 'leak.steam' && !/^BOP-/.test(e.id)) sim.clearFault(e.id); }); }
    if (id === 'rod') { sim.clearFaultByType('rod.stuck'); sim.clearFaultByType('rod.driveFailure'); }
    this._event(eqName(id) + ' 修理 完了');
  };
  /* 全交流電源喪失 (power.loss。2026-12-23)。所内母線が落ちると、電動機で回る機器はすべて止まり、受電が戻るまで起動できない。
   * 潤滑油だけは蓄電池で回る非常用の油ポンプが受け持つ。ECCS ディーゼルは母線と関係なく始動できる。
   * 機器は壊れていないので「故障」にはしない。受電の復旧は現場報告の「作業 依頼」で頼む(75 分)。 */
  BOP.prototype._acStep = function () {
    var off = !!(this.sim.faultState && this.sim.faultState.powerLoss), was = !!this.acOff, self = this;
    this.acOff = off;
    if (!off) {
      if (was) {
        this._event('所内電源 受電');
        if (this.broken.grid) { delete this.broken.grid; this.reports.forEach(function (r) { if (r.eq === 'grid' && r.st !== 'done') { r.st = 'done'; r.left = 0; } }); }
      }
      return;
    }
    if (!was) { this.breakEq('grid', '全交流電源 喪失'); if (this.eccs.vMode === 'auto' && !this.eccs.d.run && !this.broken.eccsd) { this.eccs.d.run = true; this.eccs.d.ts = 0; this.eccs.d.brk = false; } }
    ['fw', 'cp', 'cw', 'mu', 'sdc'].forEach(function (g) { self[g].forEach(function (q) { q.run = false; }); });
    this.eccs.p.forEach(function (q) { q.run = false; });
    if (this.dw) this.dw.run = false;
    this.cg.run = false; this.tb.hyd = false; this.tb.tgear = false; this.cond.vp = false;   // 空気抽出器は復水で冷やして働く
  };
  // 現場の見回りで分かる故障 (配管の漏えい・制御棒の固着) を現場報告に載せる。修理が終わるか故障が消えれば片付く
  BOP.prototype._patrol = function (dt) {
    var fs = this.sim.faultState || {}, own = (this.broken.chan ? 0.04 : 0) + (this.broken.sv ? 0.03 : 0), self = this;
    [['pipe', (fs.coolantLeakRate || 0) > 0.0005 || (fs.steamLeakFrac || 0) > own + 0.005, 600, '漏えい'], ['rod', fs.rodStuckMaxInsertion != null || fs.rodDriveFailure, 120, '固着']].forEach(function (q) {
      var k = '_pt_' + q[0];
      self[k] = q[1] ? (self[k] || 0) + dt : 0;
      if (self[k] > q[2]) self.breakEq(q[0], q[3]);
      else if (!q[1] && self.broken[q[0]]) { delete self.broken[q[0]]; self.reports.forEach(function (r) { if (r.eq === q[0] && r.st !== 'done') { r.st = 'done'; r.left = 0; } }); }
    });
  };
  // 作業依頼を受けられるか ('' なら可)
  BOP.prototype._workBlock = function (eq) {
    var sim = this.sim;
    if ((eq === 'chan' || eq === 'pipe') && (sim.n > 0.02 || sim.drumPressureMPa > (eq === 'pipe' ? 0.3 : 1.0))) return '原子炉を止めて圧力を下げてから';
    return '';
  };
  BOP.prototype._randomFault = function (dt) {
    var rate = ROLES[this.role].faultsPerHour;
    if (!this.malfunctions || rate <= 0) return;
    if (Math.random() > rate * dt / 3600) return;
    var c = [], self = this;
    this.fw.forEach(function (f, i) { if (f.run) c.push(['fw' + (i + 1), '軸受 過熱']); });
    this.cp.forEach(function (f, i) { if (f.run) c.push(['cp' + (i + 1), '軸受 過熱']); });
    this.cw.forEach(function (f, i) { if (f.run) c.push(['cw' + (i + 1), 'モーター 故障']); });
    (this._pumps || []).forEach(function (on, i) { if (on) c.push(['mcp' + (i + 1), '軸封 漏れ']); });
    if (this.cond.vp) c.push(['vp', '故障']);
    c.push(['tube', '漏れ'], ['sdc1', '漏れ'], ['sdc2', '漏れ'], ['hepa', '目詰まり']);
    if (this.cg && this.cg.run) c.push(['cg', 'モーター 故障']);
    if (!this.eccs.d.run) c.push(['eccsd', '起動 不能']);
    c = c.filter(function (x) { return !self.broken[x[0]]; });
    c.push(['valve', '']);   // 弁のどれか 1 つ
    var pick = c[Math.floor(Math.random() * c.length)];
    if (pick[0] === 'valve') {
      var vl = ['msbyp', 'msdrn', 'fwmfv', 'fwvent', 'fwiso', 'vb', 'pol0', 'pol1', 'co0', 'co1', 'co2', 'wo0', 'wo1', 'si0', 'so0', 'si1', 'so1'], k;
      for (k = 0; k < 8; k++) vl.push('sv' + k, 'dv' + k);
      for (k = 0; k < 5; k++) vl.push('fi' + k, 'fo' + k);
      var vid = vl[Math.floor(Math.random() * vl.length)];
      var ur = Math.random();
      if (ur < 0.35) this.valveStick(vid); else if (ur >= 0.85) { if (!this.chk) this.chk = {}; ur = 'fw' + (1 + Math.floor(Math.random() * 5)); if (!this.chk[ur]) this.chk[ur] = 1; } else if (ur >= 0.65) { this._addLeak(vid, 0.02); this.vwr[vid].lkT = PV().LOSS.FIND; } else { if (!this.vact) this.vact = {}; this.vact[vid] = 1; }
      return;
    }
    this.breakEq(pick[0], pick[1]);
  };

  // ---- 電動の仕切弁(主循環ポンプ・給水ポンプ・停止時冷却の入口弁・出口弁)。2026-12-07 ユーザーの指示「弁は押すと動く(物理的にあり得ない動きはダメ)」。
  // 開閉は一瞬ではなく、決まった時間(全開 ⇔ 全閉)をかけて動く。q.inP / q.outP = 開度(0〜1)、q.inT / q.outT = 行き先(動いていない時は null)。
  // q.inl / q.out(今までの真偽値)は「全閉でない」(開度 2% より上)の意味で残す(インターロック・故障の判定に使う)。
  // 流れる量は開度で決まる(仕切弁は少し開くと大きく流れる: VF)。
  var STROKE = { mcp: 40, fw: 25, sdc: 20, eccs: 20, pol: 20, vb: 10, co: 20, wo: 35, fwiso: 30, msByp: 15, msDrn: 10, fwMfv: 15, fwVent: 10 };   // 全開 ⇔ 全閉 の秒(模擬の時間)
  function VF(pos) { pos = clamp(pos, 0, 1); return 1 - Math.pow(1 - pos, 3); }
  function vInit(q) { if (q.inP == null) { q.inP = q.inl ? 1 : 0; q.outP = q.out ? 1 : 0; q.inT = null; q.outT = null; } }
  function stepSimple(v, dt, sec, acOff) {
    if (!v) return;
    if (acOff) { v.t = null; return; }
    if (v.t == null) return;
    var d = dt / Math.max(sec || 15, 0.2);
    if (Math.abs(v.t - v.p) <= d) { v.p = v.t; v.t = null; }
    else v.p += (v.t > v.p ? d : -d);
  }
  /* 弁の固着 (2026-12-24)。this.vstk = { 弁の id: 固着した開度 }。固着した弁は、直すまで今の開度のまま動かない。
   * 故障の注入 valve.stuck (value = 弁の id) と、弁を直に固着させる valveStick のどちらでも起きる。注入を解除すると固着も消える */
  BOP.prototype._vRef = function (id) {   // 弁の開度の置き場所 [持ち主, 開度の名前, 行き先の名前]
    var m = /^(sv|dv|fi|fo|si|so|ei|eo|co|wo|pol)(\d)$/.exec(id || ''), k, g, inlet;
    if (m) {
      k = +m[2];
      if (m[1] === 'pol') return this.pol[k] ? [this.pol[k], 'vP', 'vT'] : null;
      if (m[1] === 'co' || m[1] === 'wo') { g = (m[1] === 'co' ? this.cp : this.cw)[k]; if (!g) return null; if (g.vP == null) { g.vP = g.run ? 1 : 0; g.vT = null; } return [g, 'vP', 'vT']; }   // 復水・循環水ポンプの吐出弁
      g = { s: this.mcp, d: this.mcp, f: this.fw, e: this.eccs.p }[m[1][0]]; inlet = /^(sv|fi|si|ei)$/.test(m[1]);
      if (m[1] === 'si' || m[1] === 'so') g = this.sdc;
      if (!g[k]) return null;
      vInit(g[k]);
      return [g[k], inlet ? 'inP' : 'outP', inlet ? 'inT' : 'outT'];
    }
    if (id === 'msbyp') return [this.msByp, 'p', 't'];
    if (id === 'msdrn') return [this.msDrn, 'p', 't'];
    if (id === 'fwmfv') return [this.fwMfv, 'p', 't'];
    if (id === 'fwvent') return [this.fwVent, 'p', 't'];
    if (id === 'fwiso') return [this.fwiso, 'p', 't'];
    if (id === 'vb') return [this.cond, 'vbP', 'vbT'];
    if (id === 'einj') return [this.eccs, 'vPos', null];
    return null;
  };
  /* 主蒸気隔離弁 (ГПЗ、電動の仕切弁)。全閉 ⇔ 全開 45 秒(推定)。msivOpen = 指令、msivP = 開度(2026-12-26 ユーザーの指示「一瞬で変わるのは論外」)。
   * 動いている間は、タービン弁を通る蒸気も開度に合わせて絞る。msivTv = 隔離弁を閉める前のタービン弁の開度(開けた時に戻す) */
  BOP.prototype._msP = function () { return this.msivP == null ? (this.msivOpen ? 1 : 0) : this.msivP; };
  BOP.prototype._msStep = function (dt) {
    var p0 = this._msP(), p = p0, to = this.msivOpen ? 1 : 0, sim = this.sim;
    if (!(this.vstk && this.vstk.msiv != null)) p = to ? Math.min(1, p0 + dt / 45) : Math.max(0, p0 - dt / 45);   // 開き切った後も下げてしまい、開の灯が高速で点滅していた(2026-12-27)
    this.msivP = p;
    if (p >= 1) { if (p0 < 1 && this.msivTv != null) sim.setTurbineValve(this.msivTv); this.msivTv = null; return; }
    if (this.msivTv == null) this.msivTv = sim.turbineValve || 0;
    var v = this.msivTv * VF(p); if (p > p0 || (sim.turbineValve || 0) > v) sim.setTurbineValve(v);
  };
  BOP.prototype.valvePos = function (id) { if (id === 'msiv') return this._msP(); var r = this._vRef(id); return r ? (r[0][r[1]] || 0) : 0; };
  BOP.prototype.valveStick = function (id, pos) {
    if (!valveName(id)) return false;
    if (!this.vstk) this.vstk = {};
    var r = this._vRef(id);
    if (pos != null && r) r[0][r[1]] = clamp(pos, 0, 1);
    this.vstk[id] = this.valvePos(id);
    this._holdStuck();
    return true;
  };
  BOP.prototype.valveUnstick = function (id) {
    if (!this.vstk || this.vstk[id] == null) return false;
    delete this.vstk[id];
    if (this._vsF) delete this._vsF[id];
    (this.sim.faultList || []).slice().forEach(function (e) { if (e.type === 'valve.stuck' && String(e.value) === id) this.sim.clearFault(e.id); }, this);
    return true;
  };
  // 固着した弁を、固着した開度へ戻して止める
  BOP.prototype._holdStuck = function () {
    for (var id in this.vstk) this._hold(id, this.vstk[id]);
  };
  // 弁を開度 v に置いて止める
  BOP.prototype._hold = function (id, v) {
    var r = this._vRef(id); if (!r) return;
    {
      var o = r[0];
      o[r[1]] = v; if (r[2]) o[r[2]] = null;
      if (id === 'fwiso') { o.hold = true; o.open = v > 0.02; }
      else if (id === 'vb') { o.vbHold = true; o.vbOpen = v > 0.02; }
      else if (id.slice(0, 3) === 'pol') { o.use = v > 0.02; }
      else if (r[1] === 'inP') o.inl = v > 0.02;
      else if (r[1] === 'outP') o.out = v > 0.02;
    }
  };
  /* 弁の故障を現場報告へ載せる・修理の後の戻し・現場員の手動ハンドル (2026-12-24)。
   * this.vact = { 弁: 1 } は駆動部 (電動機・空気シリンダ) の故障。手動ハンドルなら動かせる。固着 (vstk) は手でも動かない */
  BOP.prototype._valveFixed = function (id) {
    this.valveUnstick(id);
    if (this.vact) delete this.vact[id];
    if (this.vwr) delete this.vwr[id];
    if (this.vtq) delete this.vtq[id];   // 修理ではトルクスイッチも復帰して返す
    (this.sim.faultList || []).slice().forEach(function (e) { if ((e.type === 'valve.actuator' || e.type === 'valve.leak' || e.type === 'valve.sticky') && String(e.value) === id) this.sim.clearFault(e.id); }, this);
  };
  /* 中間開度の摩耗・弁座の漏れ・給水ポンプの逆止弁 (2026-12-24。量と時間は pipe-valves.js の LOSS)
   * this.vwr = { 弁: { w: 摩耗 (1 で漏れ始め), lk: 漏れ (全開に対する割合), lkT: 漏れ始めてからの秒 } }、this.chk = { fw1: 1 (不良)・2 (見つかった) } */
  BOP.prototype._leak = function (id) { var w = this.vwr && this.vwr[id]; return w && w.lk || 0; };
  BOP.prototype._addLeak = function (id, d) { if (!this.vwr) this.vwr = {}; var w = this.vwr[id] || (this.vwr[id] = { w: 0 }); w.lk = Math.min(PV().LOSS.LEAK_MAX, (w.lk || 0) + d); if (w.lkT == null) w.lkT = 0; };
  BOP.prototype._wearStep = function (dt) {
    var L = PV().LOSS, self = this, hour = false, ids = ['fwiso'], k, f0 = clamp(this.sim.thermalFrac || 0, 0, 1);
    if (!this.vwr) this.vwr = {}; if (!this.chk) this.chk = {};
    (this.sim.faultList || []).forEach(function (e) {
      var v = String(e.value);
      if (e.type === 'valve.leak' && valveName(v) && !self._leak(v)) self._addLeak(v, 0.03);
      if (e.type === 'check.stuck' && /^fw[1-5]$/.test(v) && !self.chk[v]) self.chk[v] = 1;
    });
    this._wrT = (this._wrT || 0) + dt; if (this._wrT >= 3600) { this._wrT -= 3600; hour = true; }
    for (k = 0; k < 8; k++) if (this._pumps && this._pumps[k]) ids.push('sv' + k, 'dv' + k);
    for (k = 0; k < 5; k++) if (this.fw[k].run) ids.push('fi' + k, 'fo' + k);
    ids.forEach(function (id) {
      var p = self.valvePos(id), w; if (p <= 0.05 || p >= 0.9 || f0 < 0.05) return;
      w = self.vwr[id] || (self.vwr[id] = { w: 0 });
      w.w += dt / 3600 / L.WEAR_H * f0 * f0 * (p < 0.5 ? 1 : 0.4);
      if (w.w >= 0.5 && !w.wW) { w.wW = true; self._event(valveName(id) + ': 中間開度の連続使用 (振動・摩耗)'); }
      if (w.w >= 1 && !(w.lk >= 0.01 * w.w)) self._addLeak(id, 0.01 * w.w - (w.lk || 0));
      if (hour && w.w >= 1 && !(self.vstk && self.vstk[id] != null) && Math.random() < 0.15) self.valveStick(id);
    });
    for (k in this.vwr) if (this.vwr[k].lk > 0) this.vwr[k].lkT += dt;
  };
  // 逆止弁の不良: 止まった給水ポンプの前後の弁が開いていると、動いているポンプの水が逆に流れる。戻り値 = 給水の能力から引く台数
  BOP.prototype._chkStep = function (dt) {
    var L = PV().LOSS, n = 0, self = this, any = this.fw.some(function (f) { return f.run; });
    this.fw.forEach(function (f, k) {
      var id = 'fw' + (k + 1);
      if (!(self.chk && self.chk[id]) || f.run || !any || !(f.inP > 0.1) || !(f.outP > 0.1)) { f.revT = 0; return; }
      n += L.REV; self.chk[id] = 2; f.revT = (f.revT || 0) + dt;
      if (f.revT >= L.REV_WARN && f.revT - dt < L.REV_WARN) self._event(eqName(id) + ' 逆流・逆転 (逆止弁 不良)');
      if (f.revT >= L.REV_BREAK && !self.broken[id]) self.breakEq(id, '逆転により破損');
    });
    return n;
  };
  BOP.prototype._valveReports = function () {
    var self = this, now = {}, vf = {}, id;
    if (!this.vact) this.vact = {};
    (this.sim.faultList || []).forEach(function (e) { if (e.type === 'valve.actuator' && valveName(String(e.value))) { vf[String(e.value)] = 1; self.vact[String(e.value)] = 1; } });
    for (id in this._vaF) if (!vf[id]) delete this.vact[id];   // 注入した故障が解除された
    this._vaF = vf;
    Object.keys(this.vstk || {}).forEach(function (v) { now['v-' + v] = '弁 固着'; });
    Object.keys(this.vact).forEach(function (v) { if (!now['v-' + v]) now['v-' + v] = '弁 駆動部 故障'; });
    for (id in this.vwr) if (this.vwr[id].lk > 0 && this.vwr[id].lkT >= PV().LOSS.FIND && !now['v-' + id]) now['v-' + id] = '弁座 漏れ';   // 巡視で見つかる (30 分)
    for (id in this.chk) if (this.chk[id] === 2) now['c-' + id] = '逆止弁 不良';
    for (id in now) if (!this.broken[id]) this.breakEq(id, now[id]);
    for (id in this.broken) if (/^[vc]-/.test(id) && !now[id]) {
      delete this.broken[id];
      this.reports.forEach(function (r) { if (r.eq === id && r.st !== 'done') { r.st = 'done'; r.left = 0; } });
    }
  };
  function handOf(id) { var g = { sv: 'mcp', dv: 'mcp', fi: 'fw', fo: 'fw', si: 'sdc', so: 'sdc', ei: 'eccs', eo: 'eccs', pol: 'pol', co: 'co', wo: 'wo' }[String(id).replace(/\d$/, '')] || { msbyp: 'msByp', msdrn: 'msDrn', fwmfv: 'fwMfv', fwvent: 'fwVent', einj: 'eccs' }[id] || id; return PV().handTime(STROKE[g] || 20); }
  // 手動ハンドル: 着いた弁を、決めた向きへ手回しの速さで動かす。ほかの動き (電動・空気) は止める
  BOP.prototype._handStep = function (dt) {
    var c = this.crew, self = this, r, to, d;
    if (!c || !c.v) return;
    if (!c.at) { PV().crewStep(c, dt, function (k, t) { self._event(t); }, valveName); c.to = null; if (c.at) c.p = this.valvePos(c.v); return; }
    if (this.vstk && this.vstk[c.v] != null) { c.to = null; return; }
    r = this._vRef(c.v); if (!r) return;
    if (c.p == null) c.p = r[0][r[1]] || 0;
    if (c.to != null) {
      to = c.to; d = dt / handOf(c.v);
      if (Math.abs(to - c.p) <= d) { c.p = to; c.to = null; } else c.p += to > c.p ? d : -d;
    }
    this._hold(c.v, c.p);
  };
  // 電動弁の過トルク保護 (値は pipe-valves.js の TQ)。this.vtq = { 弁: { ot: トリップ, tw: 固着した弁を押している, tq: 秒, tv: 動いた量 } }
  function isMovId(id) { return AOV[id] == null && id !== 'msiv' && id !== 'einj'; }
  BOP.prototype._tqStep = function (dt) {
    var T = PV().TQ, self = this, sty = {}, id, q, r;
    if (!this.vtq) this.vtq = {};
    (this.sim.faultList || []).forEach(function (e) { if (e.type === 'valve.sticky' && valveName(String(e.value))) sty[String(e.value)] = 1; });
    for (id in this.vwr) if (this.vwr[id].w >= 1) sty[id] = 1;
    for (id in sty) if (isMovId(id) && !this.vtq[id]) this.vtq[id] = {};
    for (id in this.vtq) {
      q = this.vtq[id]; r = this._vRef(id); if (q.ot || !r) continue;
      if (q.tw && this.vstk && this.vstk[id] != null) { q.tq = (q.tq || 0) + dt; }
      else {
        q.tw = false; q.tq = 0;
        if (sty[id] && r[2] && r[0][r[2]] != null && !this.acOff) q.tv = (q.tv || 0) + dt / (STROKE[handOf0(id)] || 15); else q.tv = 0;
      }
      if (q.tq >= T.SEC || q.tv >= T.STROKE) { if (r[2]) r[0][r[2]] = null; if (id === 'fwiso') this.fwiso.hold = true; this.vtq[id] = { ot: true }; this._event(valveName(id) + ': 過トルク トリップ'); }
    }
  };
  function handOf0(id) { return { sv: 'mcp', dv: 'mcp', fi: 'fw', fo: 'fw', si: 'sdc', so: 'sdc', ei: 'eccs', eo: 'eccs', pol: 'pol', co: 'co', wo: 'wo' }[String(id).replace(/\d$/, '')] || { msbyp: 'msByp', fwvent: 'fwVent' }[id] || id; }
  BOP.prototype._stuckStep = function () {
    if (!this.vstk) this.vstk = {};
    var now = {}, was = this._vsF || {}, id;
    (this.sim.faultList || []).forEach(function (e) { if (e.type === 'valve.stuck' && valveName(String(e.value))) now[String(e.value)] = 1; });
    for (id in now) if (this.vstk[id] == null) this.valveStick(id);
    for (id in was) if (!now[id]) delete this.vstk[id];   // 注入した故障が解除された
    this._vsF = now;
  };
  BOP.prototype._valves = function (dt) { this._airStep(dt); this._stuckStep(); this._actStop(); this._holdStuck(); this._tqStep(dt); this._valveMove(dt); this._holdStuck(); this._handStep(dt); this._wearStep(dt); this._valveReports(); };
  // 駆動部が壊れた弁は、今の開度で止まる (空気作動弁は、ばねで安全側へ動く)
  BOP.prototype._actStop = function () {
    for (var id in this.vact) { var r = this._vRef(id); if (!r || (this.vstk && this.vstk[id] != null)) continue; if (AOV[id] != null && r[2]) { r[0][r[2]] = r[0][r[1]] < 1 ? 1 : null; } else if (r[2]) this._hold(id, r[0][r[1]] || 0); }
  };
  /* 計装空気。圧縮機 2 台・空気槽 (this.air)。空気が切れたら AOV をばねの力で安全側へ動かす。
   * 主蒸気隔離弁の開閉は画面側 (app.js の msivOpen) が持つので、ここでは msivAir を立て、app.js が閉める */
  BOP.prototype._airStep = function (dt) {
    var P = PV(), self = this, fv = function (t) { var s = 0; (self.sim.faultList || []).forEach(function (e) { if (e.type === t) s += +e.value || 0; }); return s; };
    if (!P) return;
    if (!this.air) this.air = P.airInit();
    var cb = fv('ia.comp'), mv = (this.msDrn && this.msDrn.t != null ? 1 : 0) + (this.fwMfv && this.fwMfv.t != null ? 1 : 0);
    P.stepAir(this.air, dt, { power: !this.acOff, moving: mv, leak: fv('ia.leak'), bad: [cb & 1, cb & 2], event: function (c, t) { self._event(t); } });
    if (this.air.lost) {
      ['msDrn', 'fwMfv'].forEach(function (k) { if (self[k] && self[k].p < 1) self[k].t = 1; });
      if (this.msivOpen && !(this.vstk && this.vstk.msiv != null)) { this.msivOpen = false; this.msivAir = this.sim.turbineValve || 0; }
    }
  };
  BOP.prototype.airLost = function () { return !!(this.air && this.air.lost); };
  BOP.prototype._valveMove = function (dt) {
    var self = this, acOff = !!this.acOff;
    // ECCS 電動ポンプの吸込弁・吐出弁(原作)。古い保存・初めは待機の系統構成(両方 開)
    this.eccs.p.forEach(function (q) { if (q.inl == null) { q.inl = true; q.out = true; } });
    ['mcp', 'fw', 'sdc', 'eccs'].forEach(function (g) {
      (g === 'eccs' ? self.eccs.p : self[g]).forEach(function (q) {
        vInit(q);
        [['inP', 'inT', 'inl'], ['outP', 'outT', 'out']].forEach(function (k) {
          if (acOff) { q[k[1]] = null; }
          else if (q[k[1]] != null) {
            var d = dt / STROKE[g], to = q[k[1]];
            if (Math.abs(to - q[k[0]]) <= d) { q[k[0]] = to; q[k[1]] = null; } else q[k[0]] += (to > q[k[0]] ? d : -d);
          }
          q[k[2]] = q[k[0]] > 0.02;
        });
      });
    });
    // 脱塩器の入口弁(使う方が開き、もう片方が閉じる)・真空破壊弁も決まった時間をかけて動く
    var dp = dt / STROKE.pol;
    this.pol.forEach(function (q) {
      if (q.vP == null) q.vP = q.use ? 1 : 0;
      if (acOff) return;
      var to = q.vT != null ? q.vT : (q.use ? 1 : 0);
      if (Math.abs(to - q.vP) <= dp) { q.vP = to; q.vT = null; }
      else q.vP += (to > q.vP ? dp : -dp);
    });
    var cd = this.cond, db = dt / STROKE.vb;
    if (cd.vbP == null) cd.vbP = cd.vbOpen ? 1 : 0;
    if (cd.vbT != null) {
      if (Math.abs(cd.vbT - cd.vbP) <= db) { cd.vbP = cd.vbT; cd.vbT = null; }
      else cd.vbP += (cd.vbT > cd.vbP ? db : -db);
      cd.vbOpen = cd.vbP > 0.02;
    } else if (!cd.vbHold) {
      var tb2 = cd.vbOpen ? 1 : 0; cd.vbP = Math.abs(tb2 - cd.vbP) <= db ? tb2 : cd.vbP + (tb2 > cd.vbP ? db : -db);
    }
    // 調節弁: 「開」「閉」を押している間だけ動く(全開 ⇔ 全閉 30 秒)
    var c = this.cvMove;
    if (c && !acOff) {
      var dv = c.dir * dt / 30, sim = this.sim;
      if (c.id === 'fv') sim.feedValve = clamp(sim.feedValve + dv, 0, 1);
      else if (c.id === 'hw') this.hw.valve = clamp(this.hw.valve + dv, 0, 1);
      else if (c.id === 'dalv') this.da.lvValve = clamp(this.da.lvValve + dv, 0, 1);
      else if (c.id === 'dast') this.da.stValve = clamp(this.da.stValve + dv, 0, 1);
      else if (c.id === 'dump') this.dump.man = clamp(this.dump.man + dv, 0, 1);
      else if (c.id === 'davent') this.da.vent = clamp((this.da.vent || 0) + dv, 0, 1);
    }
    if (!this.fwiso) this.fwiso = { open: true, p: 1, t: null };
    if (acOff) { this.fwiso.t = null; }
    else if (this.fwiso.t != null) {
      var fd = dt / STROKE.fwiso;
      if (Math.abs(this.fwiso.t - this.fwiso.p) <= fd) { this.fwiso.p = this.fwiso.t; this.fwiso.t = null; }
      else this.fwiso.p += (this.fwiso.t > this.fwiso.p ? fd : -fd);
      this.fwiso.open = this.fwiso.p > 0.02;
    } else if (!this.fwiso.hold) {
      var fi = this.fwiso, fto = fi.open ? 1 : 0, fd2 = dt / STROKE.fwiso;
      fi.p = Math.abs(fto - fi.p) <= fd2 ? fto : fi.p + (fto > fi.p ? fd2 : -fd2);
    }
    [['co', this.cp], ['wo', this.cw]].forEach(function (g) { g[1].forEach(function (c, k) { self._vRef(g[0] + k); var q = { p: c.vP, t: c.vT }; stepSimple(q, dt, STROKE[g[0]], acOff); c.vP = q.p; c.vT = q.t; }); });
    if (!this.msByp) this.msByp = { p: 0, t: null };
    if (!this.msDrn) this.msDrn = { p: 0, t: null };
    if (!this.fwMfv) this.fwMfv = { p: 0, t: null };
    if (!this.fwVent) this.fwVent = { p: 0, t: null };
    stepSimple(this.msByp, dt, STROKE.msByp, acOff);
    stepSimple(this.fwVent, dt, STROKE.fwVent, acOff);
    stepSimple(this.msDrn, dt, STROKE.msDrn, false);
    stepSimple(this.fwMfv, dt, STROKE.fwMfv, false);
  };
  function moveValve(q, side, open) {
    vInit(q);
    var P = side === 'in' ? 'inP' : 'outP', T = side === 'in' ? 'inT' : 'outT', to = open ? 1 : 0;
    q[T] = Math.abs(q[P] - to) < 1e-4 ? null : to;
    if (q[T] == null) q[P] = to;
  }
  function stopValve(q, side) {
    vInit(q);
    q[side === 'in' ? 'inT' : 'outT'] = null;
  }

  // 吸込弁が閉じたまま回すと吸込の圧力が下がり、泡が潰れて羽根車を傷める。5 秒で警報、18 秒で壊れる (2〜8号機の stepPumpGuard と同じ推定の時間)
  BOP.prototype._suctGuard = function (q, eq, run, dt) {
    if (run && VF(q.inP) < 0.12) {
      q.sucT = (q.sucT || 0) + dt;
      if (q.sucT >= 5 && !q.sW) { q.sW = true; this._event(eqName(eq) + ' キャビテーション (入口弁 閉)'); }
      if (q.sucT >= 18) this.breakEq(eq, 'キャビテーション');
    } else { q.sucT = Math.max(0, (q.sucT || 0) - dt * 2); if (q.sucT < 1) q.sW = false; }
  };

  // ---- 1 回分 (dt: 模擬の秒) ----
  BOP.prototype.step = function (dt, pumps) {
    if (!(dt > 0)) return;
    this._pumps = pumps;
    var n = Math.ceil(dt / 0.5);
    for (var i = 0; i < n; i++) this._sub(dt / n, pumps);
    this._spin(dt);
    this._apply();
  };

  // 回る機器の回転割合 (0..1)。_spin が毎ステップ更新する。始動・停止の過渡では、その機器が出す
  // 流量・能力も回転に比例して立ち上がる/下がる (指令した瞬間に全量出る/消えることはない)。
  // 主循環ポンプの炉心流量だけは engine.js 側に同じ考えの遅れ (上昇はピッチ曲線相当、下降はフライホイール) が既にあるので、ここでは重ねない。
  // 復水・循環水ポンプ: 吐出弁を閉じたまま回すと中の水が温まり、120 秒で壊れる (時間は推定)
  BOP.prototype._deadHead = function (c, eq, vid, dt, ev) {
    if (c.run && this.valvePos(vid) < 0.08) {
      c.deadT = (c.deadT || 0) + dt;
      if (c.deadT > 42 && !c.dW) { c.dW = true; ev(eqName(eq) + ' 締切運転 温度上昇 (出口弁 閉)'); }
      if (c.deadT > 120) this.breakEq(eq, '過熱 (出口弁 閉)');
    } else { c.deadT = Math.max(0, (c.deadT || 0) - dt * 1.5); if (c.deadT < 2) c.dW = false; }
  };
  BOP.prototype._spdF = function (id, on) {
    var v = this.spd && this.spd[id];
    return v == null ? (on ? 1 : 0) : v;
  };

  // ---- 回る機器の回転: 起動を押してから定格まで回り上がる・止めてから惰性で回り下がる。
  // 盤のランプは、この途中(遷移中)だけ点滅する(2026-12-06 ユーザーの指示「起動中も停止中も点滅。遷移中は点滅」)。
  // 立ち上がりの決め方は機器で使い分ける (下の PITCH_RUNUP と _spin のコメント参照)。
  /* 起動音 fan_start.mp3 のピッチ実測 (2026-12-09、スペクトルの ridge 解析):
   * 回転音の主成分は t≈1.0 秒で約 460 Hz に現れ、約 1030 Hz (t≈4.2 秒) まで上昇して落ち着く。
   * 回転比 = ridge 周波数 / 1030 Hz として取り出したのが下の表 (0〜1 秒は ridge が背景の定常成分
   * (約 355 Hz) に埋もれるため、静止 0 から線形でつないだ補間であり、実測ではない)。
   * sound.js が fan_start を鳴らす機器 (mcp/fw/cp/cw/eccs) の立ち上がりはこの表に一致させる。
   * 停止音 fan_stop.mp3 からはピッチの下降が測れなかった (主成分は約 355 Hz でほぼ一定) ため、
   * コーストダウンは音には合わせず、機器の慣性に基づく時定数で置く (「音に合わせた」とは言わない)。 */
  var PITCH_RUNUP = [[0, 0], [0.5, 0.22], [1.0, 0.45], [1.5, 0.47], [2.0, 0.60], [2.5, 0.69], [3.0, 0.78], [3.5, 0.89], [4.0, 0.96], [4.3, 1.0]];
  function pitchSpd(t) {
    if (t <= 0) return 0;
    for (var i = 1; i < PITCH_RUNUP.length; i++) {
      if (t <= PITCH_RUNUP[i][0]) {
        var a = PITCH_RUNUP[i - 1], b = PITCH_RUNUP[i];
        return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
      }
    }
    return 1;
  }
  BOP.prototype._spin = function (dt) {
    var sp = this.spd || (this.spd = {}), tm = this.spdT || (this.spdT = {}), tb = this.tb, cd = this.cond, e = this.eccs;
    // snd=true: 起動音が鳴る機器。立ち上がりは上のピッチ曲線 (時刻は始動指令からの経過)。
    // snd=false: 起動音が無い機器。立ち上がりは電動機+被駆動機の慣性による一次遅れ (up 秒)。
    //   小型補機 (数十 kW 級) は 1〜3 秒で定格回転に達するのが実機のオーダー。
    // down: コーストダウンの時定数 (全機器、慣性ベース)。MCP はフライホイール付きで意図的に長い。
    function go(id, on, snd, up, down) {
      if (sp[id] == null) { sp[id] = on ? 1 : 0; tm[id] = 99; return; }
      if (on) {
        tm[id] = (tm[id] == null ? 0 : tm[id]) + dt;
        if (snd) { var tg = pitchSpd(tm[id]); if (tg > sp[id]) sp[id] = tg; }   // 惰性回転中の再始動では現在の回転を下回らない
        else sp[id] = relax(sp[id], 1, dt, up);
        if (sp[id] > 0.998) sp[id] = 1;
      } else {
        tm[id] = 0;
        sp[id] = relax(sp[id], 0, dt, down);
        if (sp[id] < 0.002) sp[id] = 0;
      }
    }
    this.mcp.forEach(function (m, i) { go('mcp' + (i + 1), !!m.prev, true, 0, 12); });
    this.fw.forEach(function (f, i) { go('fw' + (i + 1), f.run, true, 0, 6); });
    this.cp.forEach(function (c, i) { go('cp' + (i + 1), c.run, true, 0, 3.5); });
    this.cw.forEach(function (c, i) { go('cw' + (i + 1), c.run, true, 0, 8); });
    this.mu.forEach(function (c, i) { go('mu' + (i + 1), c.run, false, 2, 3); });
    this.sdc.forEach(function (c, i) { go('sdc' + (i + 1), c.run, false, 2.5, 4); });
    e.p.forEach(function (q, i) { go('eccsP' + (i + 1), q.run, true, 0, 3.5); });
    go('vp', cd.vp, false, 1.2, 2);
    go('lube', tb.lube, false, 1.0, 1.5); go('hyd', tb.hyd, false, 1.0, 1.5); go('gland', tb.gland, false, 1.5, 3); go('tgear', tb.tgear, false, 1.2, 2);
  };

  function loopQ(n) { return n > 0 ? n / Math.sqrt(1 / 2.56 + 0.0677 * n * n) : 0; }   // ループの流量(定格の 1 台分が単位)

  /* 汽水分離器 4 基を別々に計算する(2026-12-07 ユーザーの指示「細かい計算」)。
   * RBMK は炉心を左右の半分に分け、左 = ループ 1(P-1〜4・DS-1/DS-2)、右 = ループ 2(P-5〜8・DS-3/DS-4)。
   * 平均の水位・圧力は engine.js のまとめた値のまま。ここではそこからの「ずれ」だけを出す(平均は必ず 0)。
   * - 水位: ① ループのポンプ流量が急に変わると、上昇管から戻る量(慣性 8 秒)と降水管で吸う量が食い違い、そのループの分離器の水位が動く。
   *         ② 熱に対して流量が少ないループは上昇管・分離器の蒸気が多く、水位が見かけ上高い(スウェル)。
   *         ③ 同じループの 2 基は太い連絡管で、左右のループどうしは細い連絡管でならされる(時定数 15 秒・120 秒)。
   * - 圧力: 各分離器から蒸気ヘッダまでの配管の圧力損失は蒸気量の 2 乗。発熱の多い半分(燃料の配置で決まる)の分離器ほど少し高い。 */
  BOP.prototype._drums = function (dt, le) {
    var sim = this.sim, D = this.dr;
    if (!D) D = this.dr = { g: [le[0], le[1]], inv: [0, 0, 0, 0], lv: [0, 0, 0, 0], dp: [0, 0, 0, 0], sw: [0, 0], q: [0.5, 0.5], loop: [le[0], le[1]] };
    var h = [0, 0];
    this.cells.forEach(function (c) { h[c.x < GRID_N / 2 ? 0 : 1] += Math.max(0, c.rel || 0); });
    var q0 = h[0] + h[1] > 0 ? h[0] / (h[0] + h[1]) : 0.5, q = [q0, 1 - q0];
    var th = clamp(sim.thermalFrac || 0, 0, 1.3), tot = le[0] + le[1], k, L;
    // ① 流量の食い違い(戻る量 − 吸う量)。ループどうしの差だけが分離器ごとのずれになる
    var m = [0, 0];
    for (L = 0; L < 2; L++) { D.g[L] = relax(D.g[L], le[L], dt, 8); m[L] = D.g[L] - le[L]; }
    var mm = (m[0] + m[1]) / 2;
    for (k = 0; k < 4; k++) D.inv[k] += (m[k >> 1] - mm) * 0.1 * dt;
    // ③ 連絡管でならす
    for (L = 0; L < 2; L++) {
      var a = 2 * L, pm = (D.inv[a] + D.inv[a + 1]) / 2;
      D.inv[a] = pm + (D.inv[a] - pm) * Math.exp(-dt / 15); D.inv[a + 1] = pm + (D.inv[a + 1] - pm) * Math.exp(-dt / 15);
    }
    var all = (D.inv[0] + D.inv[1] + D.inv[2] + D.inv[3]) / 4, lm = [(D.inv[0] + D.inv[1]) / 2, (D.inv[2] + D.inv[3]) / 2];
    for (k = 0; k < 4; k++) { var dl = lm[k >> 1] - all; D.inv[k] -= dl * (1 - Math.exp(-dt / 120)); D.inv[k] -= all; }
    // ② スウェル: 流量あたりの発熱(ボイド)の差
    var v = [0, 0];
    for (L = 0; L < 2; L++) v[L] = tot > 0.05 ? th * (2 * q[L]) / Math.max(0.15, 2 * le[L] / tot) : th * 2 * q[L];
    var vm = (v[0] + v[1]) / 2;
    for (L = 0; L < 2; L++) D.sw[L] = relax(D.sw[L], clamp(0.5 * (v[L] - vm), -0.35, 0.35), dt, 20);
    // 合わせて、平均を 0 にする
    var s4 = 0;
    for (k = 0; k < 4; k++) { D.lv[k] = clamp(D.inv[k] + D.sw[k >> 1], -0.6, 0.6); s4 += D.lv[k]; }
    for (k = 0; k < 4; k++) D.lv[k] -= s4 / 4;
    // 圧力: 蒸気量の 2 乗の圧力損失(定格で 0.05 MPa)のうち、平均からの差
    var r2 = [Math.pow(2 * q[0] * th, 2), Math.pow(2 * q[1] * th, 2)], r2m = (r2[0] + r2[1]) / 2;
    for (k = 0; k < 4; k++) D.dp[k] = 0.05 * (r2[k >> 1] - r2m);
    D.q = q; D.loop = [le[0], le[1]];
  };

  BOP.prototype._sub = function (dt, pumps) {
    var sim = this.sim, self = this;
    this.t += dt;
    var p = sim.drumPressureMPa, nP = sim.n, ev = function (m) { self._event(m); };
    this._valves(dt);
    this._acStep(); this._patrol(dt);

    // -- 主循環ポンプの弁
    var eff = 0, loopEff = [0, 0], effS = 0;   // eff・loopEff は回転に合わせた流量。effS は遮断器が入っている台数 (保護の信号)
    this._mcpTrip = [];
    // 故障「主循環ポンプ 流量低下」(mcp.degrade): 故障の pump.trip で止まったループ (無ければループ 1) の、運転中で壊れていない最初の 1 台の流量を下げる。
    // 一度決めた 1 台は、故障が消えるまで変えない
    var dg = (sim.faultState && sim.faultState.mcpDegrade) || 0;
    if (dg <= 0 && !(this._degF > 0)) this._degIdx = null;
    else if (dg > 0 && this._degIdx == null) {
      var LD = this._fTripLoop != null ? this._fTripLoop : 0;
      for (var qd = LD * 4; qd < LD * 4 + 4; qd++) if (pumps[qd] && this.mcp[qd].prev && !this.broken['mcp' + (qd + 1)]) { this._degIdx = qd; break; }
    }
    this._degF = go(this._degF == null ? 0 : this._degF, dg, 10, 10, dt);   // 約 10 秒かけて下がる・戻る
    var sepLv = sim.drumLevel + sim.swell;
    for (var i = 0; i < 8; i++) {
      var m = this.mcp[i], run = !!pumps[i];
      // インターロック: 分離器の水位が低い時は起動しない(吸込の水頭が足りない)
      if (run && !m.prev && sepLv < -0.3 && !this._byp('mcp')) { pumps[i] = 0; run = false; this.lastReject = 'P-' + (i + 1) + ' 起動 阻止 (分離器 水位 低)'; ev(this.lastReject); }
      // 水位の低い所で起動すると(除外した時だけ起こる)、起動の時の大流量で降水管の水頭が足りず、キャビテーションで壊れる
      if (run && !m.prev && sepLv < -0.3) m.cavT = 30;
      if (run && m.cavT > 0) { m.cavT -= dt; if (sepLv < -0.3) this.breakEq('mcp' + (i + 1), 'キャビテーション (分離器 水位 低)'); }
      if (!run) m.cavT = 0;
      if (run && !m.prev && m.out) { pumps[i] = 0; run = false; this.lastReject = 'P-' + (i + 1) + ' 起動不可: 出口弁を閉めてから起動する'; ev('P-' + (i + 1) + ' 起動 失敗 (出口弁 開)'); }
      if (run && !m.prev && !m.inl) { pumps[i] = 0; run = false; this.lastReject = 'P-' + (i + 1) + ' 起動不可: 入口弁が閉まっている'; ev('P-' + (i + 1) + ' 起動 失敗 (入口弁 閉)'); }   // 吸込弁が全開でないと起動回路が通らない
      if (run && this.acOff) { pumps[i] = 0; run = false; if (!m.prev) { this.lastReject = 'P-' + (i + 1) + ' 起動不可: 所内電源が来ていない'; ev(this.lastReject); } }
      if (run && this.broken['mcp' + (i + 1)]) { pumps[i] = 0; run = false; this.lastReject = 'P-' + (i + 1) + ' は故障中'; ev('P-' + (i + 1) + ' 故障中'); }
      this._suctGuard(m, 'mcp' + (i + 1), run, dt);
      if (run && VF(m.outP) < 0.1) {   // 出口弁を閉めて起動し 120 秒以内に開く (手順書)。過ぎると締切運転の過熱で壊れる
        m.outClosedRun += dt;
        if (m.outClosedRun > 60 && !m.dW) { m.dW = true; ev(eqName('mcp' + (i + 1)) + ' 締切運転 温度上昇 (出口弁 閉)'); }
        if (m.outClosedRun > 120) this.breakEq('mcp' + (i + 1), '過熱 (出口弁 閉)');
      } else { m.outClosedRun = 0; m.dW = false; }
      m.prev = run;
      var v1 = VF(m.inP) * VF(m.outP) * this._degMul(i), e1 = v1 * this._spdF('mcp' + (i + 1), run);   // 止めた後は、フライホイールの惰性で少しずつ減る
      eff += e1; loopEff[i >> 2] += e1; if (run && m.inl && m.out) effS += v1;
    }
    // 故障の「主循環ポンプ トリップ」(engine の pump.trip / 全交流電源喪失) は、運転中のポンプの遮断器を開いて表す
    // (ランプが消え、保護 АЗ-1/АЗ-5 も台数で働く)。台数の多いループから 1 台ずつ。修理は 記録・保守 で
    sim.pumpTripByBop = true;
    var nTr = 0;   // 全交流電源喪失は _acStep と上の起動阻止が受け持つ (ポンプは壊れていない)
    (sim.faultList || []).forEach(function (e) { if (e.type === 'pump.trip') nTr = Math.max(nTr, Math.round(e.value || 0)); });
    if (this._fTrip == null) this._fTrip = 0;
    if (nTr < this._fTrip) this._fTrip = nTr;
    while (this._fTrip < nTr) {
      this._fTrip++;
      var cntL = [0, 0], tripped = this._mcpTrip;
      for (var q = 0; q < 8; q++) if (pumps[q] && this.mcp[q].prev && tripped.indexOf(q) < 0) cntL[q >> 2]++;
      var LL = cntL[1] > cntL[0] ? 1 : 0, pick = -1;
      for (q = LL * 4; q < LL * 4 + 4; q++) if (pumps[q] && this.mcp[q].prev && tripped.indexOf(q) < 0) { pick = q; break; }
      if (pick < 0) break;
      this._fTripLoop = LL;
      effS -= VF(this.mcp[pick].inP) * VF(this.mcp[pick].outP) * this._degMul(pick);
      this.breakEq('mcp' + (pick + 1), 'トリップ');
    }
    effS = Math.max(0, effS);
    this._mcpTrip.forEach(function (k) { pumps[k] = 0; self.mcp[k].prev = false; });
    this.mcpEff = eff;
    // 主循環ポンプの振動 [mm/s]: 8 台のうち一番大きい値。羽根車が傷むと、流量が落ちる前から増える
    var fs0 = sim.faultState || {}, vb0 = eff > 0.05 ? 1.8 + (fs0.mcpVib || 0) + 12 * dg + 12 * (fs0.pumpDegradation || 0) : 0;
    this.mcpVib = relax(this.mcpVib == null ? vb0 : this.mcpVib, vb0, dt, 5);
    sim.setPumpsRunning(effS);
    // ループごとの流量の分け方: 並べたポンプの特性(揚程 = H0(1-(q/1.6)^2))と、ループの配管・チャンネルの抵抗(流量の 2 乗)の釣り合い。
    // 定格(1 ループ 3 台)で 1 台 = 1。台数が多いループほど 1 台あたりは減る(2 台 0.82・4 台 1.10 倍のループ流量)。
    this.loopFlow = [loopQ(loopEff[0]), loopQ(loopEff[1])];
    this._mcpProtect(dt, loopEff);
    // 全体の流量(engine.js へ): 定格(6 台)までは、この 2 ループの流量の和。定格より多い台数では、1 台分ずつ今までどおり台数に寄せる
    // (初期条件の低出力試験は 8 台・流量 133% で釣り合わせてあり、ここを和(110%)にすると、ボイドが増えて出力が暴走した)
    var E = this.loopFlow[0] + this.loopFlow[1];
    if (sim.setPumpFlowEquiv) sim.setPumpFlowEquiv(eff <= 6 ? E : E + (eff - E) * Math.min(1, eff - 6));
    this._drums(dt, this.loopFlow);

    // -- 復水器・タービンへ行った蒸気 (定格比)
    var turbSteam = sim.steamUseFrac || 0, dumpS = sim.dumpFrac || 0;
    // 脱気器 水位 高高高 (2.9 m): 加熱蒸気弁と水位調節弁を閉じる(原作の自動動作「DA 高高で蒸気弁閉」)。2.85 m まで下がると解ける
    if (this.da.level > 2.9) { if (!this._daHH) ev('脱気器 水位 高高高: 加熱蒸気弁・水位調節弁 閉'); this._daHH = true; }
    else if (this.da.level < 2.85) this._daHH = false;
    if (this._daHH) this.da.stValve = Math.max(0, this.da.stValve - dt / 8);
    var daHeat = this.da.stValve * (p > 0.5 ? 0.05 : 0) * F * Math.min(1, turbSteam * 4); // タービンの抽気
    var toCond = Math.max(0, turbSteam + dumpS - daHeat / F);

    // -- 復水貯蔵タンク・補給
    var muFlow = 0;
    this.mu.forEach(function (u, k) { muFlow += 120 * self._spdF('mu' + (k + 1), u.run); });
    // -- 純水製造(80 t/h)。樹脂は 1 回の再生で約 3 万 t 作れる。残りが 1 割を切ると出口の導電率が上がり、尽きると自動で止まる
    if (this.muFailT > 0) this.muFailT = Math.max(0, this.muFailT - dt);
    var dw = this.dw;
    if (!dw) dw = this.dw = { run: false, tank: 0.7, cap: 0.85, regen: 0, cond: 0.1 };
    if (dw.regen > 0) { dw.regen -= dt; if (dw.regen <= 0) { dw.regen = 0; dw.cap = 1; ev('純水製造 樹脂 再生 完了'); } }
    var dwMake = dw.regen <= 0 && dw.cap > 0 && dw.tank < 1 ? 80 * RF(dw, 'run') : 0;
    if (dwMake > 0) {
      dw.cap = Math.max(0, dw.cap - dwMake * dt / 3600 / 30000);
      if (dw.cap <= 0) { dw.run = false; ev('純水製造 停止 (樹脂 寿命)'); }
    }
    dw.cond = relax(dw.cond, dwMake > 0 ? 0.1 + Math.max(0, 0.1 - dw.cap) * 40 : 0.1, dt, 120);
    if (dw.tank <= 0.005) muFlow = 0;
    this.money.water += muFlow * dt / 3600 * PRICE.water;
    this.money.bal -= muFlow * dt / 3600 * PRICE.water;
    dw.tank = clamp(dw.tank + (dwMake - muFlow) * dt / 3600 / 2000, 0, 1);
    this.dwFlow = dwMake;

    // -- ホットウェル
    var cpN = 0; this.cp.forEach(function (c, k) { cpN += self._spdF('cp' + (k + 1), c.run) * Math.min(1, self.valvePos('co' + k) / 0.3); });
    var cpCap = cpN * 3000;
    var fwFlow = sim.feedFlowFrac * F;
    // 脱気器の水位調節は自動の時、ホットウェルの水位を優先する(張り込み中にホットウェルを空にして復水ポンプを止めない)
    var daSet = this.da.set == null ? 2.1 : this.da.set, daPset = this.da.pset == null ? 0.69 : this.da.pset;
    if (this.da.lvAuto && !this._daHH) this.da.lvValve = go(this.da.lvValve, clamp(fwFlow / 6000 + (daSet - this.da.level) * 0.6, 0, 1) * clamp((this.hw.level + 200) / 120, 0, 1), 8, 8, dt);   // 調節弁は全閉から全開まで約 8 秒
    if (this._daHH) this.da.lvValve = Math.max(0, this.da.lvValve - dt / 8);
    var cpFlow = Math.min(cpCap, this.da.lvValve * 6000);
    var hwSet = this.hw.set == null ? 0 : this.hw.set;
    if (this.hw.auto) this.hw.valve = go(this.hw.valve, clamp((cpFlow - toCond * F) / 600 + (hwSet - this.hw.level) * 0.01, 0, 1), 8, 8, dt);
    var cstTot = this.cst[0] + this.cst[1];
    var mkFlow = cstTot > 0.02 ? this.hw.valve * 600 : 0;
    // ホットウェル オーバーフロー弁(自動): 設定 +130 mm を超えると開き、復水貯蔵タンクへ戻す。+100 mm を切ると閉じる
    var hwO = this.hw.ovf || 0;
    hwO = this.hw.level > hwSet + 130 ? Math.min(1, hwO + dt / 10) : (this.hw.level < hwSet + 100 ? Math.max(0, hwO - dt / 10) : hwO);
    this.hw.ovf = hwO;
    var rejFlow = hwO * clamp((this.hw.level - hwSet - 60) * 8, 0, 800);
    this.hw.level += (toCond * F + mkFlow - rejFlow - cpFlow) / 0.2 * dt / 3600;
    this.hw.level = clamp(this.hw.level, -400, 400);
    if (this.hw.level < -300 && this.cp.some(function (c) { return c.run; }) && !this._byp('cp')) { this.cp.forEach(function (c) { c.run = false; }); ev('復水ポンプ トリップ (ホットウェル 水位 低)'); }
    // ホットウェルが空に近いまま回すと、吸込の水が無くキャビテーションで壊れる
    this.cp.forEach(function (c, k) {
      if (c.run && self.hw.level < -370) { c.cavT = (c.cavT || 0) + dt; if (c.cavT > 20) self.breakEq('cp' + (k + 1), 'キャビテーション'); }
      else c.cavT = 0;
      self._deadHead(c, 'cp' + (k + 1), 'co' + k, dt, ev);
    });
    this.cw.forEach(function (c, k) { self._deadHead(c, 'cw' + (k + 1), 'wo' + k, dt, ev); });
    this.cpFlow = cpFlow; this.mkFlow = mkFlow; this.hwRej = rejFlow;

    // -- 復水浄化
    var polEff = 0;
    this.pol.forEach(function (q) {
      if (q.regen > 0) { q.regen -= dt; if (q.regen <= 0) { q.regen = 0; q.cap = 1; ev('脱塩器 再生 完了'); } }
    });
    // 入口弁が開いている脱塩器に水が流れる(切り替えの途中は両方に分かれる)
    this.pol.forEach(function (q) { var f = VF(q.vP == null ? (q.use ? 1 : 0) : q.vP); if (q.regen <= 0 && q.cap > 0 && f > 0) { polEff += f; q.cap = Math.max(0, q.cap - f * cpFlow / (F * 30) * dt / 3600); } });
    polEff = Math.min(1, polEff);
    var condTarget = 1.8 - 1.7 * polEff + (this.broken.tube ? 1.2 : 0);
    this.conductivity = relax(this.conductivity, condTarget, dt, 900);

    // -- 脱気器
    if (this.da.stAuto && !this._daHH) this.da.stValve = clamp(this.da.stValve + (daPset - this.da.press) * 0.02 * dt, 0, 1);
    if (this._daHH) this.da.stValve = 0;
    var pTarget = Math.max(0.1, Math.min(this.da.stValve * p * 0.2, p) * (1 - 0.25 * VF(this.da.vent || 0)));   // ベント弁を開けると蒸気が逃げて圧力が下がる
    this.da.press = relax(this.da.press, pTarget, dt, 60);
    // 脱気器 オーバーフロー弁(自動): 設定 +0.5 m を超えると開き、復水貯蔵タンクへ戻す。+0.4 m を切ると閉じる
    var daO = this.da.ovf || 0;
    daO = this.da.level > daSet + 0.5 ? Math.min(1, daO + dt / 10) : (this.da.level < daSet + 0.4 ? Math.max(0, daO - dt / 10) : daO);
    this.da.ovf = daO;
    var daRej = daO * 600; this.daRej = daRej;
    this.da.level += (cpFlow + daHeat - fwFlow - daRej) / 110 * dt / 3600;
    if (this.da.level > 3.2) this.da.level = 3.2;
    this.da.level = Math.max(0, this.da.level);

    // -- 給水ポンプ
    var fwEff = 0, fwMinFlow = VF(this.fwMfv ? this.fwMfv.p : 0) >= 0.15;
    for (var j = 0; j < 5; j++) {
      var f = this.fw[j], id = 'fw' + (j + 1);
      this._suctGuard(f, id, f.run, dt);
      if (f.run && VF(f.outP) < 0.1 && !fwMinFlow) {
        f.outClosedRun += dt;
        if (f.outClosedRun > 32 && !f.dW) { f.dW = true; ev(eqName(id) + ' 締切運転 温度上昇 (出口弁・ミニマムフロー弁 閉)'); }
        if (f.outClosedRun > 90) this.breakEq(id, '過熱 (出口弁 閉)');
      } else { f.outClosedRun = Math.max(0, (f.outClosedRun || 0) - dt * 1.5); if (f.outClosedRun < 2) f.dW = false; }
      fwEff += VF(f.inP) * VF(f.outP) * this._spdF(id, f.run);   // 止めた後・弁を閉じる途中は、回転と開度に合わせて減る
      // ミニマムフロー弁を通って脱気器へ戻る水 [t/h](1 台 450 t/h = 定格の約 25 %。推定)。水は脱気器へ戻るので、水位には出ない(2026-12-26)
      f.rec = this.da.level > 0.3 ? 450 * VF(f.inP) * VF(f.outP) * this._spdF(id, f.run) * VF(this.fwMfv ? this.fwMfv.p : 0) * PV().fillF(this.fill) : 0;
    }
    // -- 主蒸気管 暖管・前後差圧 ΔP・ウォーターハンマー物理
    if (!this.msWarm) this.msWarm = { warm: 1, pDn: p, dp: 0, hammer: 0, tempC: 285, _hEvt: false };
    var mw = this.msWarm, bypP = this.msByp ? this.msByp.p : 0, drnP = this.msDrn ? this.msDrn.p : 0, msM;
    this._msStep(dt); msM = VF(this.msivP);
    var flowPass = Math.max(msM, bypP * 0.25);
    var pTgt = flowPass > 0.01 ? p : 0;
    var tauP = msM > 0.05 ? 4 : (bypP > 0.02 ? Math.max(12, 30 / Math.max(bypP, 0.1)) : (drnP > 0.1 ? 35 : 240));
    mw.pDn += (pTgt - mw.pDn) * (1 - Math.exp(-dt / tauP));
    var mLk = flowPass <= 0.01 ? Math.max(this._leak('msiv'), this._leak('msbyp')) : 0;   // 弁座の漏れ: 全閉でも下流へ少しずつ回り込む
    if (mLk > 0) { var pLk = p * mLk / (mLk + 0.05 * drnP); if (mw.pDn < pLk) mw.pDn = Math.min(pLk, mw.pDn + p * mLk / 18 * dt); }
    if (mw.pDn < 0.005) mw.pDn = 0;
    mw.dp = Math.max(0, p - mw.pDn);
    PV().heatPipe(mw, dt, { pUp: p, pDn: mw.pDn, tStm: Math.max(35, sim.coolantTempC || 285), byp: bypP, drn: drnP, main: msM }, function () { ev('主蒸気管 昇温率 高 (熱応力)'); });   // 管壁の温度・昇温率・ドレン温度
    if (msM > 0.15 && p >= 0.8 && mw.warm < 0.65 && drnP < 0.2) {
      mw.hammer = clamp(mw.hammer + dt * 0.35, 0, 1);
      if (!mw._hEvt) { mw._hEvt = true; this.tb.vib += 3.5; this._addLeak('msiv', 0.01); this._addLeak('msbyp', 0.01); ev('主蒸気管 ウォーターハンマー発生 (暖管・ドレン抜き不足)'); }
    } else {
      mw.hammer = clamp(mw.hammer - dt * 0.1, 0, 1);
      if (mw.hammer < 0.05) mw._hEvt = false;
    }
    // 給水管の満水 (水張り・空気抜き)
    if (!this.fill) this.fill = PV().fillInit(false);
    PV().stepFill(this.fill, dt, { vent: this.fwVent ? this.fwVent.p : 0, wet: this.da.level > 0.3 && this.fw.some(function (x) { return x.inP > 0.12; }), run: this.fw.some(function (x) { return x.run; }), event: function (c, t) { ev(t); } });
    this.fw.forEach(function (x, k) { if (x.run && self.fill.a > PV().FILL.BAD) { x.airT = (x.airT || 0) + dt; if (x.airT > 18) self.breakEq('fw' + (k + 1), 'キャビテーション'); } else x.airT = 0; });
    // 脱気器が空に近いまま回すと、吸込の水が無くキャビテーションで壊れる
    this.fw.forEach(function (x, k) {
      if (x.run && self.da.level < 0.2) { x.cavT = (x.cavT || 0) + dt; if (x.cavT > 20) self.breakEq('fw' + (k + 1), 'キャビテーション'); }
      else x.cavT = 0;
    });
    if (this.da.level < 0.5 && !this._byp('fp') && this.fw.some(function (x) { return x.run; })) {
      this.fw.forEach(function (x) { x.run = false; }); ev('給水ポンプ トリップ (脱気器 水位 低)');
    }
    if (this.da.press < 0.2 && sim.feedFlowFrac > 0.3 && this.fw.some(function (x) { return x.run; })) {
      this.fw.forEach(function (x) { x.run = false; }); ev('給水ポンプ トリップ (脱気器 圧力 低)');
    }
    fwEff = Math.max(0, fwEff - this._chkStep(dt)) * (1 - PV().LOSS.MFV * VF(this.fwMfv ? this.fwMfv.p : 0)) * PV().fillF(this.fill);   // 逆流しているポンプと、ミニマムフロー弁から戻る分
    this.fwEff = fwEff;
    this.feedCap = clamp(fwEff * 0.70, 0, 1) * (this.da.level > 0.3 ? 1 : 0) * Math.max(VF(this.fwiso ? this.fwiso.p : 1), this._leak('fwiso') * 0.2);   // 給水隔離弁

    // -- ECCS
    var e = this.eccs, eflow = 0;
    e.p.forEach(function (q, k) { eflow += 0.06 * self._spdF('eccsP' + (k + 1), q.run) * (q.inP == null ? 1 : VF(q.inP) * VF(q.outP)); });
    // 非常用ディーゼル: 起動指令 → 0.5 秒で始動空気弁が開き空気で回す(クランキング)→ 1.25 秒で着火し回り上がる(約 3.5 秒で定格)
    // → 電圧が確立して 10 秒で発電機の遮断器が入り、ここで初めて注水できる(非常用 DG の 10 秒起動。起動の音 dg_start と同じ時間)
    if (e.d.run) {
      if (e.d.ts == null) { e.d.ts = 99; e.d.brk = true; }   // 古い保存: もう回っている
      e.d.ts += dt;
      if (e.d.ts < 0.5) e.d.rpm = 0;
      else if (e.d.ts < 1.25) e.d.rpm = Math.max(e.d.rpm, 150 * (e.d.ts - 0.5) / 0.75);
      else e.d.rpm = relax(e.d.rpm, e.d.set, dt, 0.7);
      if (!e.d.brk && e.d.ts >= 10 && e.d.rpm > 0.95 * e.d.set) e.d.brk = true;
      // 遠心ポンプ: 定格回転を下回ると揚程が炉の圧力に負けて流量が急に減る(原作)。1,425 rpm(定格の 95%)から 1,200 rpm で 0
      e.d.pf = go(e.d.pf, e.d.brk ? 1 : 0, 3, 3, dt);   // 遮断器が入ってから、注水ポンプが約 3 秒で回り上がる
      // 過回転: 1,700 rpm を 5 秒超えると壊れる(原作「上限を超えると壊れる」)。警報は 1,600 rpm 超
      e.d.ovT = e.d.rpm > 1700 ? (e.d.ovT || 0) + dt : 0;
      if (e.d.ovT > 5) this.breakEq('eccsd', '過回転');
    } else { e.d.ts = 0; e.d.brk = false; e.d.rpm = relax(e.d.rpm, 0, dt, 8); e.d.pf = go(e.d.pf, 0, 3, 3, dt); }
    eflow += 0.05 * (e.d.pf || 0) * Math.min(e.d.rpm, 1500) / 1500 * clamp((e.d.rpm - 1200) / 225, 0, 1);
    var lvlInd = sim.drumLevel + sim.swell;
    if (e.vMode === 'auto') {
      var want = (lvlInd < -0.55 || (sim.azActive && lvlInd < -0.3)) ? 1 : (lvlInd > 0 ? 0 : (e.vPos > 0 ? 1 : 0));
      e.vPos = clamp(e.vPos + (want ? 0.1 : -0.1) * dt, 0, 1);
    } else e.vPos = clamp(e.vPos + (e.vMode === 'open' ? 0.1 : -0.1) * dt, 0, 1);
    if (this.vstk && this.vstk.einj != null) e.vPos = this.vstk.einj;
    // ECCS ポンプ・ディーゼルの自動起動: 自動の時、分離器 水位 低低 (-55 mm) で起動する(原作の「ECCS ポンプ 自動起動」)
    if (e.vMode === 'auto' && lvlInd < -0.55) {
      var eStart = false;
      e.p.forEach(function (q) { if (!q.run) { q.run = true; eStart = true; } });
      if (!e.d.run && !this.broken.eccsd) { e.d.run = true; e.d.ts = 0; e.d.brk = false; eStart = true; }
      if (eStart) ev('ECCS 自動 起動 (分離器 水位 低低)');
    }
    var autoAZ = function (why) {
      if (!self.rx.ascram || sim.azActive) return;
      sim._event('AUTO_AZ', '保護系による自動AZ (' + why + ')'); sim.az5();
    };
    // 分離器 水位 高高高 (+45 mm、2 秒): タービン トリップと AZ(湿分の持ち込みからタービンを守る)。低低低 (-70 mm、2 秒): AZ
    this._lvHT = lvlInd > 0.45 ? (this._lvHT || 0) + dt : 0;
    if (this._lvHT > 2) {
      if (!sim.turbineTripped) { sim.tripTurbine(); ev('タービン トリップ (分離器 水位 高高高)'); }
      autoAZ('分離器 水位 高高高');
    }
    this._lvLT = lvlInd < -0.70 ? (this._lvLT || 0) + dt : 0;
    if (this._lvLT > 2) autoAZ('分離器 水位 低低低');
    var cstOk = (this.cst[0] + this.cst[1]) > 0.02;
    e.flow = cstOk ? eflow * e.vPos * (1 + 0.8 * clamp(1 - p / 7, 0, 1)) : 0;   // 遠心ポンプは、炉の圧力が下がるほど多く入る
    if (e.flow > 0.02 && sim.coolantTempC > 150) {
      e.shock += e.flow * (sim.coolantTempC - 100) / 150 * dt / 40;
      if (e.shock > 1) { e.shock = 0; this.breakEq('chan', '熱衝撃'); }
    } else e.shock = Math.max(0, e.shock - dt / 3600);

    if (e.flow > 0.02) autoAZ('ECCS 注入');   // ECCS 注入でスクラム
    // ECCS で炉を満水にすると、分離器・主蒸気の安全弁が水を吹いて壊れる(原作)。水位 +150 mm を 5 秒、圧力がある時
    this._ovfT = (e.flow > 0.005 && lvlInd > 1.5 && sim.drumPressureMPa > 1.0) ? (this._ovfT || 0) + dt : 0;
    if (this._ovfT > 5 && !this.broken.sv) this.breakEq('sv', '水を吹いて破損 (ECCS 満水)');

    // CST の出入り
    var draw = (mkFlow + e.flow * F) * dt / 3600 / 5000; // タンク 1 基 5000 t
    var fill = (muFlow + rejFlow + (this.daRej || 0)) * dt / 3600 / 5000;
    var hi = this.cst[0] >= this.cst[1] ? 0 : 1;
    this.cst[hi] = Math.max(0, this.cst[hi] - draw);
    this.cst[this.cst[0] <= this.cst[1] ? 0 : 1] = Math.min(1, this.cst[this.cst[0] <= this.cst[1] ? 0 : 1] + fill);

    // -- 停止時冷却
    var sdcFrac = 0;
    this.sdcFlow = [0, 0];
    for (var k = 0; k < 2; k++) {
      var q = this.sdc[k];
      if (p < 2.0) { var sv = VF(q.inP) * VF(q.outP) * this._spdF('sdc' + (k + 1), q.run); sdcFrac += 0.012 * sv; this.sdcFlow[k] = 450 * sv; }
    }
    this.sdcFrac = sdcFrac;

    // -- 炉ドレン
    var d = this.drain;
    var dset = (d.set == null ? 50 : d.set) / 100;   // 炉ドレン設定 [mm] (水位の単位 1.0 = 100 mm)
    if (d.mode === 'auto') d.pos = clamp(d.pos + (lvlInd > dset ? 0.1 : (lvlInd < dset - 0.3 ? -0.1 : 0)) * dt, 0, 1);
    else d.pos = clamp(d.pos + (d.mode === 'open' ? 0.1 : -0.1) * dt, 0, 1);

    // -- 燃料
    var wk = 0, sumWK = 0, cnt = 0, peak = 0;
    this.cells.forEach(function (c) { var kk = c.b < 0 ? 0 : kOf(c.b); sumWK += c.w * kk; cnt++; });
    var meanWK = sumWK / cnt;
    this.cells.forEach(function (c) {
      var rel = c.b < 0 ? 0 : c.w * kOf(c.b) / meanWK;
      c.rel = rel;
      if (rel > peak) peak = rel;
      if (!self.fuelFreeze && c.b >= 0) c.b += BURN_PER_HOUR * Math.max(0, sim.thermalFrac) * rel * dt / 3600;
    });
    this.peaking = peak;
    // 象限(I 右上・II 左上・III 左下・IV 右下)ごとの燃焼度による出力の比 → 局所中性子束(engine の _localShape)
    var qs = [0, 0, 0, 0], qc = [0, 0, 0, 0], RR = GRID_N / 2;
    this.cells.forEach(function (c) { var k = c.y < RR ? (c.x >= RR ? 0 : 1) : (c.x < RR ? 2 : 3); qs[k] += c.rel; qc[k]++; });
    var qa = qs.map(function (v, k) { return qc[k] ? v / qc[k] : 1; }), qm = (qa[0] + qa[1] + qa[2] + qa[3]) / 4;
    this.quadRel = qa.map(function (v) { return qm > 0 ? v / qm : 1; });
    this.burnPcm = 10000 * (this._wk() - this.wk0);
    var over = 0; this.cells.forEach(function (c) { if (c.b > B_LIMIT) over++; });
    this.overLimit = over;
    if (over > 0 && !this.broken.chan && Math.random() < over * 0.2 * dt / 3600) this.breakEq('chan', '燃焼度 上限 超え');

    // 燃料交換機
    var z = this.rzm;
    if (z.t > 0) {
      z.t -= dt;
      if (z.t <= 0) {
        z.t = 0;
        var cell = this.cells[z.ch];
        if (z.st === 'connecting') { z.st = 'connected'; ev('燃料交換機 接続 ' + this.chName(z.ch)); }
        else if (z.st === 'extracting') {
          cell.b = -1; this.spent++; this.money.storage += PRICE.storage; this.money.bal -= PRICE.storage;
          z.st = 'connected'; z.hold = ''; ev('燃料 抜取 ' + this.chName(z.ch));
        } else if (z.st === 'loading') {
          if (this.newStock > 0) this.newStock--; else { this.money.fuel += PRICE.fuel; this.money.bal -= PRICE.fuel; }
          cell.b = 0; this.refuelToday++; z.st = 'connected'; z.hold = ''; ev('燃料 装荷 ' + this.chName(z.ch));
        } else if (z.st === 'detaching') { z.st = 'idle'; z.ch = -1; }
      }
    }

    // -- タービン
    var tb = this.tb, tripped = sim.turbineTripped;
    if (tripped && tb.brk) { tb.brk = false; ev('発電機 遮断器 開放 (タービン トリップ)'); }
    if (!tripped && !tb.hyd) { sim.tripTurbine(); ev('タービン トリップ (制御油 圧力 低)'); tripped = true; }
    if (!tripped && !tb.lube && tb.rpm > 50 && !this._byp('lube')) { sim.tripTurbine(); ev('タービン トリップ (潤滑油 圧力 低)'); tripped = true; }
    if (this.broken.tgear) tb.tgear = false;
    var tvMax = tb.main ? 1 : 0.12;
    this.gridHz = 50 + 0.015 * Math.sin(sim.t / 37) + 0.008 * Math.sin(sim.t / 11);
    if (tb.brk) {
      tb.rpm = 60 * this.gridHz;
      tb.rpmRef = tb.rpm;
      if (tb.auto) {
        // 分離器圧力制御 (タービン弁): 蒸気発生量へのフィードフォワード + PI。
        // 旧実装は積分のみ (弁開度を圧力偏差で積分) で、圧力側も積分応答のため位相が遅れ、
        // 弁開度と電気出力が周期約 240 秒・±230 MWe でハンチングした (2026-12-09 実測)。PI+FF に置き換え。
        // FF: 蒸気消費 tv・(p/P定格) が蒸気発生量 thermalFrac と釣り合う開度を先に置き、PI は残差だけを直す。
        var gen = clamp(sim.thermalFrac, 0, 1.2);
        var ff = gen * (sim.def.drumPressureRatedMPa / Math.max(p, 0.5));
        var perr = p - tb.pset;
        tb.pInt = clamp((tb.pInt || 0) + perr * dt, -10, 10); // 積分 [MPa·s]。寄与は最大でも開度 ±0.05
        var tvc = clamp(ff + 0.35 * perr + 0.005 * tb.pInt, 0, 1);
        var tdv = clamp(tvc - sim.turbineValve, -0.03 * dt, 0.03 * dt); // 弁の速度制限 3%/秒
        sim.setTurbineValve(clamp(sim.turbineValve + tdv, 0, 1));
      }
    } else {
      if (!tripped && tb.auto) {
        var target = Math.min(tb.hold, 3000);
        var rate = RATES[tb.rate] / 60;
        if (tb.rpmRef < target) tb.rpmRef = Math.min(target, tb.rpmRef + rate * dt);
        else if (tb.rpmRef > target) tb.rpmRef = Math.max(target, tb.rpmRef - rate * dt);
        var ref = tb.rpmRef + (tb.rpmRef >= 2990 ? 1.2 : 0);
        var need = 0.06 * Math.pow(ref / 3000, 2) * (7 / Math.max(p, 0.5)) + 0.0004 * (ref - tb.rpm);
        sim.setTurbineValve(clamp(need, 0, 1));
      }
      var rpm0 = tb.rpm;
      var tv = tripped ? 0 : Math.min(sim.turbineValve, tvMax);
      var torque = tv * Math.min(p / 7, 1.2);
      var rpmEq = 3000 * Math.sqrt(Math.max(0, torque / 0.06));
      if (tripped || rpmEq < tb.rpm) tb.rpm = relax(tb.rpm, rpmEq, dt, tripped ? 400 : 60);
      else tb.rpm = relax(tb.rpm, rpmEq, dt, 40);
      // ターニング: 重い軸をモータで 0→4 rpm へ約 40 秒かけて回し上げる (一瞬で 4 rpm にしない)
      if (tb.tgear && tb.rpm < 4) tb.rpm = Math.min(4, Math.max(tb.rpm, rpm0) + 0.1 * dt);
      if (tb.tgear && tb.rpm > 60) { tb.tgear = false; ev('ターニング 自動 切'); }
      if (!tripped && tb.rpm > 3300) { sim.tripTurbine(); ev('タービン トリップ (過速度)'); }
    }
    if (tb.rpm < 30 && tb.tgear) tb.turned += dt;
    if (tb.rpm < 1 && !tb.tgear) tb.turned = Math.max(0, tb.turned - dt * 0.2);
    if (tb.rpm > 50 && tb.rpm < 400 && tb.turned < 300 && tb.bowed === 0 && !tb.brk) { tb.bowed = 4; ev('タービン 振動 大 (ターニング 不足)'); }
    tb.bowed = Math.max(0, tb.bowed - dt / 150);
    if (tb.rpm > 400) tb.turned = 999;
    var steaming = tb.rpm > 100 || tb.brk;
    tb.metalT = relax(tb.metalT, steaming ? 285 : 40, dt, steaming ? 1800 : 20000);
    var water = (!tb.drainOpen && tb.rpm > 50 && tb.rpm < 1500 && tb.metalT < 150) ? 2.5 : 0;
    var crit = (!tb.brk && tb.rpm > 1700 && tb.rpm < 1900) ? 2.5 : 0;
    var stress = (!tb.brk && tb.auto && tb.rate === 3 && tb.metalT < 200 && tb.rpm > 100 && tb.rpm < 2990) ? 1.5 : 0;
    var vibT = (tb.rpm > 5 ? 0.8 + 0.8 * tb.rpm / 3000 : 0) + tb.bowed + water + crit + stress + (this.broken.gen ? 1.5 : 0) + (this.broken.brg && tb.rpm > 5 ? 3 * tb.rpm / 3000 : 0);
    tb.vib = relax(tb.vib, vibT, dt, 8);
    var dexpT = (steaming ? (285 - tb.metalT) / 80 : 0) + (sim.electricMW > 0 ? 0.3 : 0);
    tb.dexp = relax(tb.dexp, dexpT, dt, 300);
    tb.bearingT = relax(tb.bearingT, (tb.lube ? 40 + 28 * tb.rpm / 3000 : 40 + 120 * tb.rpm / 3000), dt, 120);
    if (!sim.turbineTripped && tb.vib > 7.1) { sim.tripTurbine(); ev('タービン トリップ (振動 大)'); }
    if (!sim.turbineTripped && Math.abs(tb.dexp) > 3) { sim.tripTurbine(); ev('タービン トリップ (伸び差 大)'); }
    if (!sim.turbineTripped && tb.bearingT > 110 && !this._byp('lube')) { sim.tripTurbine(); ev('タービン トリップ (軸受 温度 高)'); }
    // 逆電力: 並列中に発電機が電力を送れない(系統から電力を受けて電動機運転になる)まま 20 秒続くと、発電機の遮断器を開く
    this._rpT = (tb.brk && !sim.turbineTripped && sim.electricMW < 2) ? (this._rpT || 0) + dt : 0;
    if (this._rpT > 20) { this._rpT = 0; tb.brk = false; tb.rpm = 3000; tb.rpmRef = 3000; tb.hold = 3000; ev('発電機 遮断器 開放 (逆電力)'); }
    // -- 発電機の励磁: 無負荷定格電圧で 1500 A、定格 1000 MW で約 4500 A。AVR 自動は電圧(並列中は力率)を保つように励磁を合わせる
    var mw = Math.max(0, sim.electricMW || 0), sp = clamp(tb.rpm / 3000, 0, 1.1);
    var excNeed = tb.brk ? 1500 + 3000 * mw / 1000 : 1500 * sp;
    if (tb.exc == null) tb.exc = excNeed;
    if (tb.avr !== false) tb.exc = relax(tb.exc, tb.rpm > 300 ? excNeed + (tb.brk ? 300 : 0) : 0, dt, 3);
    tb.exc = clamp(tb.exc, 0, 7000);
    // 界磁の遅れ: 励磁を動かしても、電圧と無効電力は 1〜2 秒かけて動く (遮断器を開けば無効電力はその場で 0)
    var kvT = tb.brk ? 20 + clamp((tb.exc - excNeed) / 1000, -2, 2) : clamp(20 * sp * tb.exc / 1500, 0, 30), mvT = (tb.exc - excNeed) * 0.15;
    tb.kv = tb.kv == null ? kvT : relax(tb.kv, kvT, dt, 1);
    tb.mvar = tb.brk ? (tb.mvar == null ? mvT : relax(tb.mvar, mvT, dt, 1)) : 0;
    // 界磁喪失 (励磁が必要量の 55% 未満、5 秒) と過励磁 (6500 A 超、10 秒) は発電機の遮断器を開く
    this._excLT = tb.brk && tb.exc < 0.55 * excNeed ? (this._excLT || 0) + dt : 0;
    this._excHT = tb.brk && tb.exc > 6500 ? (this._excHT || 0) + dt : 0;
    if (this._excLT > 5 || this._excHT > 10) {
      var why = this._excLT > 5 ? '界磁 喪失' : '過励磁'; this._excLT = this._excHT = 0;
      tb.brk = false; tb.rpm = 3000 + mw / 1000 * 150; tb.rpmRef = 3000; tb.hold = 3000; sim.tripTurbine(); ev('発電機 遮断器 開放 (' + why + ')');
    }
    tb.h2 = relax(tb.h2 == null ? 0.4 : tb.h2, this.broken.gen ? 0.1 : 0.4, dt, 600);
    tb.statT = relax(tb.statT == null ? 30 : tb.statT, 30 + 15 * mw / 1000 + (tb.brk ? 0 : 0), dt, 300);
    if (tb.bearingT > 130 && !this.broken.brg) this.breakEq('brg', '焼損 (軸受 温度 高)');   // 油が切れたまま回すと軸受のメタルが溶ける
    var fGen = tb.rpm / 60;
    tb.phase = ((tb.phase + 360 * (fGen - this.gridHz) * dt) % 360 + 540) % 360 - 180;
    tb.slipHz = tb.brk ? 0 : fGen - this.gridHz; if (tb.brk) tb.phase = 0;

    // -- 復水器
    var cwN = 0, cwEff = 0; this.cw.forEach(function (c, k) { var wv = Math.min(1, self.valvePos('wo' + k) / 0.3); if (c.run && !self.broken['cw' + (k + 1)] && wv > 0.1) cwN++; cwEff += self._spdF('cw' + (k + 1), c.run) * wv; });
    // 循環水ポンプが 1 台でも止まると、負荷 60% 超ではタービン トリップ(→ 自動 AZ)。原作の「循環水 1 台喪失で TG トリップ+AZ」
    if (cwN < (this.cwN || 0) && tb.brk && !sim.turbineTripped && sim.electricMW > 600) { sim.tripTurbine(); ev('タービン トリップ (循環水 ポンプ 停止)'); }
    var cd = this.cond;
    var vbLeak = VF(cd.vbP == null ? (cd.vbOpen ? 1 : 0) : cd.vbP); // 真空破壊弁の開き具合で空気が入る
    // 蒸気噴射式の空気抽出器とグランド蒸気は所内蒸気で動く。受入弁が閉だと抽出器は空気を引けず、軸封も効かない
    var auxOk = tb.auxSt !== false; tb.auxF = tb.auxSt == null ? 1 : RF(tb, 'auxSt');
    var ejOk = cd.vp && auxOk && !this.broken.vp, glOk = tb.gland && auxOk;
    // vacMax = 蒸気の凝縮で決まる真空。空気の漏れ込みは下で別に引く
    var vacMax = this.broken.disk ? 0 : 97 * (1 - vbLeak);
    vacMax -= toCond * (cwEff >= 1 ? 18 - 15 * Math.min(1, (cwEff - 1) / 0.9) : 18 + 102 * (1 - cwEff));   // 循環水の量に合わせて連続に変わる
    // ホットウェル 水位 高: 細管が水に浸かって凝縮しなくなる(原作)。+200 mm から浸かり始め、+350 mm で凝縮が止まる
    var hwSub = clamp((this.hw.level - 200) / 150, 0, 1);
    if (hwSub > 0) vacMax -= hwSub * (40 + 60 * Math.min(1, toCond * 5));
    if (cwN === 0 && toCond > 0.05) vacMax = 0;   // 循環水が無いと蒸気は凝縮しない。入ってくる分だけ圧力が上がり、真空は無くなる
    vacMax = Math.max(vacMax, 0);
    if (ejOk && !glOk) vacMax = Math.min(vacMax, 60);
    if (!ejOk && vacMax > cd.vac) vacMax = cd.vac;   // 空気を引く物が無ければ、真空は良くならない
    var tauV = this.broken.disk ? 15 : vbLeak > 0.02 ? 120 + 180 * (1 - vbLeak) : (vacMax > cd.vac ? 150 : (cwN === 0 && toCond > 0.05 ? 30 : 300));
    var vac0 = cd.vac;
    cd.vac = relax(cd.vac, vacMax, dt, tauV);
    // 抽出器が止まっても、真空は少しずつしか落ちない: 漏れ込む空気は毎分 1 kPa ほど (軸封に蒸気が無ければ 4 kPa ほど)。2026-12-23
    if (vbLeak <= 0.02 && !this.broken.disk) {
      if (!ejOk) cd.vac = Math.max(0, cd.vac - (glOk ? 1 : 4) / 60 * dt);
      else if (!glOk && cd.vac < vac0) cd.vac = Math.max(cd.vac, Math.min(vac0, vac0 - 3 / 60 * dt));
    }
    if (cwN === 0 && toCond > 0.05 && cd.vac < 1 && !this.broken.disk) this.breakEq('disk', '破裂 (復水器 圧力 高)');
    if (!sim.turbineTripped && tb.rpm > 500 && cd.vac < 60 && !this._byp('vactrip')) { sim.tripTurbine(); ev('タービン トリップ (復水器 真空 低)'); }
    // 真空が無いまま蒸気を流し続けると、排気室の圧力が上がって破裂板が割れる
    if (!sim.turbineTripped && tb.rpm > 500 && cd.vac < 30 && !this.broken.disk) { cd.lowT = (cd.lowT || 0) + dt; if (cd.lowT > 30) this.breakEq('disk', '破裂 (排気 圧力 高)'); }
    else cd.lowT = 0;
    this.cwN = cwN;
    // 主蒸気ダンプ: 復水器の真空が低い・循環水が止まっている時は開かない(インターロック)。除外すると、そのまま復水器へ流れる
    this.dumpAvail = (this._byp('dump') || (cd.vac > 55 && cwN > 0)) && !this.broken.disk;

    // -- HEPA・放射線
    var h = this.hepa;
    // バイパス弁: 差圧 2.3 kPa で自動で開く(原作の自動動作)。開いている間はフィルタを通らないので差圧は下がるが、放射能はこされない
    if (h.dp > 2.3 && !h.byp && h.open) { h.byp = true; ev('HEPA バイパス弁 自動 開 (差圧 高)'); }
    if (h.open && !h.byp) h.dp += (0.01 + 0.02 * nP + 0.6 * VF(this.da.vent || 0)) * dt / 3600;   // 脱気器のベント弁は HEPA へ排気する。開くほど負担が増す(原作)
    // 脱気器 冠水(水位 3.15 m 以上): ベントから水があふれて HEPA がぬれ、交換が要る(原作)
    this._daFloodT = this.da.level >= 3.15 ? (this._daFloodT || 0) + dt : 0;
    if (this._daFloodT > 3 && !this.broken.hepa) this.breakEq('hepa', '冠水 (脱気器 水位 非常 高)');
    else if (h.byp) h.dp = relax(h.dp, Math.min(h.dp, 0.3), dt, 120);
    if (h.dp > 2.5 && !this.broken.hepa) this.breakEq('hepa', '目詰まり');
    var filt = h.open && h.dp < 2.5 && !h.byp;
    var radT = 0.2 + (this.broken.chan ? 25 : 0) * (filt ? 0.1 : 1) + (!h.open && nP > 0.05 ? 4 : 0) + (h.dp > 2.5 ? 3 : 0) + (h.byp && nP > 0.05 ? 0.6 : 0);
    h.T = relax(h.T == null ? 30 : h.T, 25 + 20 * nP + (this.broken.chan ? 25 : 0) + (!h.open && nP > 0.05 ? 30 : 0), dt, 300);
    h.rad = relax(h.rad, radT, dt, 60);

    // -- カバーガス・黒鉛の温度
    if (this.cg.heSet != null) this.cg.he += clamp(this.cg.heSet - this.cg.he, -0.02 * dt, 0.02 * dt);   // 充てん・放出の弁で少しずつ
    var g = this.cg, gOn = g.run && !this.broken.cg;
    var tgrT = Math.max(sim.coolantTempC || 30, 30) + Math.max(0, sim.thermalFrac || 0) * 380 * (1.25 - 0.5 * g.he) * (gOn ? 1 : 1.15);
    g.tgr = relax(g.tgr, tgrT, dt, 1800);
    g.moist = relax(g.moist, this.broken.chan ? 3 : 0.05, dt, gOn ? 120 : 600);
    if (g.tgr > 750) { g.hot += dt; if (g.hot > 600 && !this.broken.chan) { this.breakEq('chan', '破損 (黒鉛 過熱)'); g.hot = 0; } } else g.hot = 0;

    // -- 修理
    this.reports.forEach(function (r) {
      if (r.st === 'fixing') { r.left -= dt; if (r.left <= 0) self._fixDone(r); }
    });

    // -- 収支 (売電)
    var sale = Math.max(0, sim.electricMW) * dt / 3600 * PRICE.sale;
    this.money.sales += sale; this.money.bal += sale;

    this._randomFault(dt);
    this._apply();
  };

  // sim.ext に今の値を入れる
  BOP.prototype._apply = function () {
    var x = this.sim.ext; if (!x) return;
    var tb = this.tb;
    x.feedCap = this.feedCap != null ? this.feedCap : 1;
    x.feedValveMax = this.lvl.main ? 1 : 0.3;
    x.feedOneElement = this.lvl.oneElem;
    x.levelSet = this.lvl.set / 100;
    x.eccsFrac = this.eccs.flow || 0;
    x.burnupPcm = this.burnPcm || 0;
    x.quadRel = this.quadRel || [1, 1, 1, 1];
    x.fuelTempAdd = Math.max(0, (this.peaking || 1) - (this.peak0 || 1) - 0.1) * 400;
    x.sdcFrac = this.sdcFrac || 0;
    x.drnFrac = PV().LOSS.DRN * VF(this.msDrn ? this.msDrn.p : 0) * (this.msWarm && this.sim.drumPressureMPa > 0 ? clamp(this.msWarm.pDn / this.sim.drumPressureMPa, 0, 1) : 0);
    x.drainFrac = this.drain.pos * 0.08;
    x.dumpAvail = this.dumpAvail != null ? this.dumpAvail : true;
    x.dumpCap = 0.3;   // 主蒸気ダンプの容量: 原作は定格蒸気の 30%
    x.dumpManual = this.dump.auto ? null : this.dump.man;
    x.genOnline = tb.brk;
    x.turbineValveMax = tb.main ? 1 : 0.12;
    x.elecEff = clamp((this.cond.vac - 55) / 40, 0, 1) * (1 - 0.03 * (tb.brk ? RF(tb, 'drainOpen') : 0));
    x.autoScram = this.rx.ascram;
    x.rodBlockByp = this._byp('rodblk');
    // 原作: タービンを復帰していないと、原子炉出力 2% を超えて上げられない(引抜阻止)
    x.rodBlockExtra = (this.sim.turbineTripped && this.sim.thermalFrac > 0.02) ? 'TG_RESET' : '';
    if (this.dump.auto) this.sim.pressureSetMPa = this.dump.set;
  };

  // 発電機が並列して 80 MW 以上でなければ理由を返す(3 要素・給水主弁・タービン ドレン閉の関門)
  BOP.prototype._gate80 = function () {
    if (!this.tb.brk) return '発電機が並列していない';
    if (this.sim.electricMW < 80) return '発電機出力が 80 MW に達していない';
    return '';
  };

  BOP.prototype.chName = function (i) {
    var c = this.cells[i]; if (!c) return '--';
    return (c.y + 10) + '-' + (c.x + 30);
  };
  BOP.prototype.cellAt = function (x, y) {
    for (var i = 0; i < this.cells.length; i++) if (this.cells[i].x === x && this.cells[i].y === y) return i;
    return -1;
  };

  // 制御棒の自動 (出力設定へ)。急な出力上昇を防ぐため、反応度を見て引抜の速さを抑える
  /* 主循環ポンプの停止・流量低下による保護 (チェルノブイリ原子力発電所 КМПЦ 運転規程 p.54-55)。台数は遮断器で数える。
   *  АЗ-5 (スクラム): 1 つのポンプ室で 4 台中 3 台・3 台中 2 台・2 台中 1 台が止まった時 (= 残りが 1 台以下)。
   *                   流量が 5000 m3/h (定格 8000 の 0.625) まで下がったポンプが 4 台中 3 台・3 台中 2 台・2 台中 1 台。
   *  АЗ-1 (出力 60% へ): 4 台中 2 台・3 台中 1 台が止まった時 (= 残り 2 台)。流量低が 4 台中 2 台・3 台中 1 台。
   *  流量低は、起動後に出口弁が一度全開になったポンプだけを数える (起動中の弁の開き途中では出さない。推定)。
   *  運転規程 p.11: 出力 60% 超はループあたり 3 台運転 (1 台予備)。60% 超で 2 台以下のループがあれば記録に出す。 */
  BOP.prototype._degMul = function (i) { return this._degIdx === i ? 1 - (this._degF || 0) : 1; };
  BOP.prototype._mcpProtect = function (dt, loopEff) {
    var sim = this.sim, self = this;
    if (!this._mcpCnt) this._mcpCnt = [-1, -1];
    if (!this._lowAz1) this._lowAz1 = [false, false];
    for (var L = 0; L < 2; L++) {
      var cnt = 0, low = 0, armed = 0;
      for (var j = 0; j < 4; j++) {
        var i = L * 4 + j, m = this.mcp[i];
        if (!m.prev) { m.flowArmed = false; m.lowT = 0; m.q1 = 0; continue; }
        cnt++;
        if (VF(m.outP) > 0.99) m.flowArmed = true;
        if (!m.flowArmed) continue;
        armed++;
        // 1 台の流量 (定格 1 台分 = 8000 m3/h が 1)。弁で絞られた分は loopEff の内訳で配る
        var e1 = VF(m.inP) * VF(m.outP) * this._degMul(i) * this._spdF('mcp' + (i + 1), true);
        var q1 = loopEff[L] > 0 ? this.loopFlow[L] * e1 / loopEff[L] : 0;
        m.q1 = q1;
        m.lowT = q1 < 0.625 ? (m.lowT || 0) + dt : 0;
        if (m.lowT > 1) low++;
      }
      var prev = this._mcpCnt[L];
      this._mcpCnt[L] = cnt;
      if (!this.rx.ascram || sim.azActive) continue;
      var room = 'ループ ' + (L + 1);
      if (prev >= 2 && cnt <= 1) {
        sim._event('AUTO_AZ', '保護系による自動AZ (' + room + ' 主循環ポンプ 停止 ' + (prev - cnt) + '/' + prev + ')'); sim.az5(); return;
      }
      if (armed >= 2 && low >= armed - 1) {
        sim._event('AUTO_AZ', '保護系による自動AZ (' + room + ' 主循環ポンプ 流量低 ' + low + '/' + armed + ')'); sim.az5(); return;
      }
      if (prev >= 3 && cnt === 2) { this.rx.pset = Math.min(this.rx.pset, 60); sim.az1(room + ' 主循環ポンプ 停止 ' + (prev - cnt) + '/' + prev); }
      else if (armed >= 3 && low >= armed - 2 && low > 0 && !this._lowAz1[L]) { this._lowAz1[L] = true; this.rx.pset = Math.min(this.rx.pset, 60); sim.az1(room + ' 主循環ポンプ 流量低 ' + low + '/' + armed); }
      if (low === 0) this._lowAz1[L] = false;
    }
    // 運転規程 p.11: 60% 超はループあたり 3 台
    var few = this._mcpCnt[0] < 3 || this._mcpCnt[1] < 3;
    if (sim.thermalFrac > 0.62 && few && !sim.azActive) {
      if (!this._fewMsg) { this._fewMsg = true; this._event('出力 60% 超で主循環ポンプが 3 台に満たないループがある (運転規程: 60% 超は各ループ 3 台)'); }
    } else if (sim.thermalFrac < 0.58 || !few) this._fewMsg = false;
  };

  BOP.prototype.rodAuto = function (dt) {
    var sim = this.sim;
    if (sim.azActive) { this._autoRun = false; return; }
    if (sim.az1Active) return;   // АЗ-1 が棒を動かしている間は、自動は待つ
    // 自動は臨界前から入れておける。棒を動かし始めるのは中性子束 4% から (原作)。一度動き出したら 0.5% までは保つ
    if (sim.autoPermit && sim.autoPermit()) this._autoRun = true;
    else if (!this._autoRun || sim.n < 0.005) { this._autoRun = false; return; }
    var target = Math.max(this.rx.pset / 100, 0.001);
    var pv = this.rx.tcorr && sim.thermalFrac > 0.02 ? sim.thermalFrac : sim.n;
    var ratio = Math.max(pv, 1e-9) / target;
    var rhoDes = clamp(-120 * Math.log(ratio), -300, 60); // 出力が設定より低い時は最大 +60 pcm
    var rho = sim._reactivityBreakdown().totalPcm;
    var v = clamp((rho - rhoDes) * 0.00004, -0.004, 0.004); // 正なら挿入
    // 中心群を選んでいる時は、中心群は手で置いた所に残し、自動は外側 (A・B 群) だけを動かす
    // (原作の Center Core Only: 中心だけ引いて臨界へ近づけ、自動制御が外側の棒で調整する。2026-12-15)
    if (sim.rodGroup === 'C') {
      var vo = v / 0.4;   // 外側 (A・B) は反応度の 4 割 (engine.js ROD_WEIGHTS)
      // 外側が入り切っていて挿入が要る時 (中心だけで臨界にした直後) は中心群を挿入する
      if (v > 0 && sim.rodGroups.A >= 0.999 && sim.rodGroups.B >= 0.999) { sim.commandRods(clamp(sim.rodGroups.C + v / 0.6 * dt, 0, 1), 'C'); return; }
      sim.commandRods(clamp(sim.rodGroups.A + vo * dt, 0, 1), 'A');
      sim.commandRods(clamp(sim.rodGroups.B + vo * dt, 0, 1), 'B');
      return;
    }
    // 全棒: 各群を今の位置から同じだけ動かす (位置をそろえない。引き切った群をいきなり上から挿すと正のスクラム効果が出る 2026-12-16)
    ['C', 'A', 'B'].forEach(function (k) { sim.commandRods(clamp(sim.rodGroups[k] + v * dt, 0, 1), k); });
  };

  // 保持点をそこへ上げてよいか ('' なら可)。下げるのはいつでもよい
  BOP.prototype.holdBlock = function (h) {
    var tb = this.tb;
    if (h <= tb.hold || tb.brk || this._byp('hold')) return '';
    if (tb.metalT < HOLD_TMIN[h]) return '車室の温まりが足りない';
    if (Math.abs(tb.dexp) > HOLD_DEXP_MAX) return '伸び差が大きい';
    return '';
  };

  // タービンを復帰してよいか ('' なら可)
  BOP.prototype.tgResetBlock = function () {
    if (this.broken.brg) return 'タービン 軸受は故障中';
    if (!this.tb.hyd) return '制御油が止まっている';   // 油圧が無いと弁が開かない(物理。除外できない)
    if (this.sim.azActive) return 'AZ 作動中';   // 計算側でも AZ 中は TG 復帰を断る(engine.resetTurbine)。盤も同じ理由を出す
    if (this._byp('tgreset')) return '';
    if (!this.tb.lube) return '潤滑油が止まっている';
    if (this.cond.vac < 70) return '復水器の真空が低い';   // 真空 低 の警報(70)より上。回すと 60 未満でトリップする
    if (!this.tb.gland) return 'グランド蒸気が入っていない';   // 原作: タービン復帰の条件に軸封蒸気
    return '';
  };

  // 主蒸気隔離弁の前後差圧インターロック (高圧かつ ΔP > 0.5 MPa 時は暖管バイパスで均圧するまで開阻止)
  BOP.prototype.msivLock = function (open) {
    if (this.vstk && this.vstk.msiv != null) return valveName('msiv') + ': 弁 固着故障 (動作不能)';
    if (this.airLost()) return '計装空気 喪失 (フェイルセーフ動作)';
    if (!open) return '';
    var p = this.sim ? this.sim.drumPressureMPa : 0;
    var dp = this.msWarm ? this.msWarm.dp : 0;
    if (p > 1.0 && dp > 0.5 && !this._byp('dump')) return '前後差圧 高 (ΔP ' + dp.toFixed(2) + ' MPa — 暖管バイパス弁で均圧)';
    return '';
  };

  // ---- 操作 (data-act の名前)。使った時は true、断った時は理由の文字列、知らない名前は false
  BOP.prototype.act = function (a) {
    var m, sim = this.sim, tb = this.tb, self = this, g80;
    function num(k) { return +m[k]; }
    if (this.acOff && /^((fw|cp|cw|mu|sdc)-start-\d|eccs-start-\d|dw-start|cg-start|tgear-on|hyd-start|vp-start)$/.test(a)) return '所内電源が来ていない';
    var av = this.vstk && actValve(a);
    if (av && av[1] !== 'stop' && this.vstk[av[0]] != null) { if (isMovId(av[0]) && !(this.crew && this.crew.at && this.crew.v === av[0]) && !this.acOff) { if (!this.vtq) this.vtq = {}; if (!this.vtq[av[0]]) this.vtq[av[0]] = {}; this.vtq[av[0]].tw = true; } var sm = valveName(av[0]) + ': 弁 固着故障 (動作不能)'; this._event(sm); return sm; }
    if (this.acOff && /^((mcp|fw|sdc|eccs)-(in|out)-(open|close)-\d|(cp|cw)-out-(open|close)-\d|fwiso-(open|close)|msbyp-(open|close)|fwvent-(open|close)|pol-(use|open|close)-[AB])$/.test(a)) return 'AC 電源喪失 (電動弁 操作不能)';
    if ((m = /^tqrst-([a-z]+\d?)$/.exec(a)) && valveName(m[1])) {
      if (this.vtq && this.vtq[m[1]] && this.vtq[m[1]].ot) { delete this.vtq[m[1]]; this._event(valveName(m[1]) + ': 過トルク 復帰'); }
      return true;
    }
    var tv = this.vtq && actValve(a);
    if (tv && tv[1] !== 'stop' && this.vtq[tv[0]] && this.vtq[tv[0]].ot && !(this.crew && this.crew.at && this.crew.v === tv[0])) { var tm = valveName(tv[0]) + ': 過トルク トリップ中 (復帰要)'; this._event(tm); return tm; }
    if ((m = /^crew-([a-z]+\d?)$/.exec(a)) && valveName(m[1])) {
      if (!this.crew) this.crew = { v: null, left: 0, at: false, to: null, p: null };
      this.crew.to = null; this.crew.p = null;
      return PV().crewCmd(this.crew, m[1], function (k, t) { self._event(t); }, valveName) || true;
    }
    var hv = this.crew && this.crew.at && actValve(a);
    if (hv && hv[0] === this.crew.v) {   // 現場の手動ハンドル
      var ht = hv[1] === 'open' ? 1 : 0;
      this.crew.to = hv[1] === 'stop' || Math.abs((this.crew.p == null ? this.valvePos(hv[0]) : this.crew.p) - ht) < 1e-4 ? null : ht;
      return true;
    }
    var va = this.vact && actValve(a);
    if (va && va[1] !== 'stop' && this.vact[va[0]]) return valveName(va[0]) + ': 駆動部 故障 (操作不能)';
    if (this.airLost() && /^(msdrn|fwmfv)-/.test(a)) return '計装空気 喪失 (フェイルセーフ動作)';
    if ((m = /^iac-(start|stop)-([12])$/.exec(a))) {
      var ik = +m[2] - 1, PA = PV();
      if (!this.air) this.air = PA.airInit();
      if (!!this.air.on[ik] === (m[1] === 'start')) return false;
      var iw = PA.airCmd(this.air, ik, m[1] === 'start', !this.acOff);
      return iw || true;
    }
    if ((m = /^mcp-(in|out)-(open|close|stop)-(\d)$/.exec(a))) { if (m[2] === 'stop') stopValve(this.mcp[num(3) - 1], m[1]); else moveValve(this.mcp[num(3) - 1], m[1], m[2] === 'open'); return true; }
    if ((m = /^fw-(in|out)-(open|close|stop)-(\d)$/.exec(a))) { if (m[2] === 'stop') stopValve(this.fw[num(3) - 1], m[1]); else moveValve(this.fw[num(3) - 1], m[1], m[2] === 'open'); return true; }
    if ((m = /^(cp|cw)-out-(open|close|stop)-(\d)$/.exec(a))) { var oc = this[m[1]][num(3) - 1]; if (!oc) return true; this._vRef((m[1] === 'cp' ? 'co' : 'wo') + (num(3) - 1)); oc.vT = m[2] === 'stop' ? null : (m[2] === 'open' ? 1 : 0); return true; }
    if ((m = /^(msbyp|msdrn|fwmfv|fwvent)-(open|close|stop)$/.exec(a))) {
      var vk = m[1] === 'msbyp' ? 'msByp' : (m[1] === 'msdrn' ? 'msDrn' : (m[1] === 'fwvent' ? 'fwVent' : 'fwMfv'));
      if (!this[vk]) this[vk] = { p: 0, t: null };
      if (m[2] === 'stop') this[vk].t = null;
      else { var to2 = m[2] === 'open' ? 1 : 0; this[vk].t = Math.abs(this[vk].p - to2) < 1e-4 ? null : to2; if (this[vk].t == null) this[vk].p = to2; }
      return true;
    }
    // 調節弁を押している間だけ動かす: cv-<弁>-open / cv-<弁>-close(押した時)、cv-stop(離した時)。押すと自動制御は手動に替わる
    if ((m = /^cv-(fv|hw|dalv|dast|dump|davent)-(open|close)$/.exec(a))) {
      var cid = m[1];
      if (cid === 'fv') sim.setFeedAuto(false); else if (cid === 'hw') this.hw.auto = false;
      else if (cid === 'dalv') this.da.lvAuto = false; else if (cid === 'dast') this.da.stAuto = false;
      else if (cid === 'dump' && m[2] === 'open' && !this.dumpAvail) return this.broken.disk ? '復水器 破裂板は故障中' : '復水器の真空が低い';
      else if (cid === 'dump' && this.dump.auto) { this.dump.auto = false; this.dump.man = clamp(sim.dumpFrac / 0.3 || 0, 0, 1); }
      this.cvMove = { id: cid, dir: m[2] === 'open' ? 1 : -1 }; return true;
    }
    if (a === 'cv-stop') { this.cvMove = null; return true; }
    if ((m = /^fw-(start|stop)-(\d)$/.exec(a))) {
      var f = this.fw[num(2) - 1], fid = 'fw' + m[2];
      if (m[1] === 'start' && f.run) return false;   // 既にその状態の操作は無効(計算側ガード)
      if (m[1] === 'stop' && !f.run) return false;
      if (m[1] === 'stop') { f.run = false; return true; }
      if (this.broken[fid]) return 'ПЭН-' + m[2] + ' は故障中';
      if (!f.inl && !this._byp('fp')) return '入口弁が閉まっている';
      if (this.da.level < 0.5 && !this._byp('fp')) return '脱気器の水位が低い';   // 吸込の水が無い (運転中は同じ水位でトリップする)
      // 吐出母管の圧力: 他の給水ポンプが回っていれば昇圧されている。母管が 3.4 MPa 未満の時は出口弁を閉めて起動する(原作 500 psig。空の母管へ一気に流れて過負荷になる)
      var hdrP = this.fw.some(function (x) { return x.run && x.out; }) ? Math.max(sim.drumPressureMPa + 1.5, 3.5) : sim.drumPressureMPa;
      if (f.out && hdrP < 3.4) { this._event('ПЭН-' + m[2] + ' 起動 失敗 (出口弁 開)'); return '出口弁を閉めてから起動する'; }
      f.run = true; return true;
    }
    if ((m = /^(cp|cw|mu)-(start|stop)-(\d)$/.exec(a))) {
      var arr = this[m[1]], q = arr[num(3) - 1];
      if (q.run === (m[2] === 'start')) return false;   // 既にその状態の操作は無効(計算側ガード)
      if (m[2] === 'start' && this.broken[m[1] + m[3]]) return eqName(m[1] + m[3]) + ' は故障中';
      if (m[2] === 'start' && m[1] === 'cp' && this.hw.level < -250 && !this._byp('cp')) return 'ホットウェルの水位が低い';
      // 補給水ポンプは純水タンクから吸う。タンクが空に近いと起動しない(原作「補給水ポンプ 起動失敗」の警報)
      if (m[2] === 'start' && m[1] === 'mu' && (!this.dw || this.dw.tank < 0.05)) { this.muFailT = 30; this._event('補給水ポンプ ' + m[3] + ' 起動 失敗 (純水タンク 低)'); return '純水タンクの水位が低い'; }
      if (m[1] !== 'mu') { this._vRef((m[1] === 'cp' ? 'co' : 'wo') + (num(3) - 1)); if (m[2] === 'start') q.vT = 1; }   // 起動に連動して吐出弁が開く
      q.run = m[2] === 'start'; return true;
    }
    if ((m = /^byp-([a-z]+)-(on|off)$/.exec(a)) && (m[1] === 'ascram' || BYPASS.indexOf(m[1]) >= 0)) {
      var on = m[2] === 'on', k2 = m[1];
      if (k2 === 'ascram') { if (this.rx.ascram === !on) return false; this.rx.ascram = !on; }
      else { if (this.byp[k2] === on) return false; this.byp[k2] = on; }
      this._event('インターロック ' + BYP_NAME[k2] + (on ? ' 除外' : ' 使用'));
      this._apply();
      return true;
    }
    switch (a) {
      case 'hw-auto': this.hw.auto = true; return true;
      case 'hw-man': this.hw.auto = false; return true;
      case 'hw-plus': this.hw.auto = false; this.hw.valve = clamp(this.hw.valve + 0.05, 0, 1); return true;
      case 'hw-minus': this.hw.auto = false; this.hw.valve = clamp(this.hw.valve - 0.05, 0, 1); return true;
      case 'da-lv-auto': this.da.lvAuto = true; return true;
      case 'da-lv-man': this.da.lvAuto = false; return true;
      case 'da-lv-plus': this.da.lvAuto = false; this.da.lvValve = clamp(this.da.lvValve + 0.05, 0, 1); return true;
      case 'da-lv-minus': this.da.lvAuto = false; this.da.lvValve = clamp(this.da.lvValve - 0.05, 0, 1); return true;
      case 'da-st-auto': this.da.stAuto = true; return true;
      case 'da-st-man': this.da.stAuto = false; return true;
      case 'da-st-plus': this.da.stAuto = false; this.da.stValve = clamp(this.da.stValve + 0.05, 0, 1); return true;
      case 'da-st-minus': this.da.stAuto = false; this.da.stValve = clamp(this.da.stValve - 0.05, 0, 1); return true;
      case 'lvl-1e': this.lvl.oneElem = true; return true;
      // 原作の切替の関門(2026-12-15): 3 要素・給水主弁・タービン ドレン閉は発電機出力 80 MW から。起動弁へは熱出力 20% 超では戻せない
      case 'lvl-3e': if (this.lvl.oneElem && (g80 = this._gate80())) return g80; this.lvl.oneElem = false; return true;
      case 'fv-startup': if (this.lvl.main && sim.thermalFrac > 0.2) return '熱出力 20% 超では給水起動弁へ戻せない'; this.lvl.main = false; return true;
      case 'fv-main': if (!this.lvl.main && (g80 = this._gate80())) return g80; this.lvl.main = true; return true;
      case 'lvlset-plus': this.lvl.set = clamp(this.lvl.set + 10, -100, 100); return true;
      case 'lvlset-minus': this.lvl.set = clamp(this.lvl.set - 10, -100, 100); return true;
      case 'eccs-v-auto': this.eccs.vMode = 'auto'; return true;
      case 'eccs-v-open': this.eccs.vMode = 'open'; return true;
      case 'eccs-v-close': this.eccs.vMode = 'close'; return true;
      case 'eccs-start-d':
        if (this.eccs.d.run) return false;   // 既にその状態の操作は無効(計算側ガード)
        if (this.broken.eccsd) { this._event('ECCS ディーゼル 起動 失敗'); return 'ECCS ディーゼルは故障中'; }
        this.eccs.d.run = true; this.eccs.d.ts = 0; this.eccs.d.brk = false; return true;
      case 'eccs-stop-d': if (!this.eccs.d.run) return false; this.eccs.d.run = false; return true;
      case 'drain-auto': this.drain.mode = 'auto'; return true;
      case 'drset-plus': this.drain.set = clamp((this.drain.set == null ? 50 : this.drain.set) + 5, 0, 100); return true;
      case 'drset-minus': this.drain.set = clamp((this.drain.set == null ? 50 : this.drain.set) - 5, 0, 100); return true;
      case 'hwset-plus': this.hw.set = clamp((this.hw.set || 0) + 10, -200, 200); return true;
      case 'hwset-minus': this.hw.set = clamp((this.hw.set || 0) - 10, -200, 200); return true;
      case 'daset-plus': this.da.set = clamp(Math.round(((this.da.set == null ? 2.1 : this.da.set) + 0.05) * 100) / 100, 1.5, 2.7); return true;
      case 'daset-minus': this.da.set = clamp(Math.round(((this.da.set == null ? 2.1 : this.da.set) - 0.05) * 100) / 100, 1.5, 2.7); return true;
      case 'dapset-plus': this.da.pset = clamp(Math.round(((this.da.pset == null ? 0.69 : this.da.pset) + 0.01) * 100) / 100, 0.4, 0.9); return true;
      case 'dapset-minus': this.da.pset = clamp(Math.round(((this.da.pset == null ? 0.69 : this.da.pset) - 0.01) * 100) / 100, 0.4, 0.9); return true;
      case 'davent-plus': this.da.vent = clamp((this.da.vent || 0) + 0.05, 0, 1); return true;
      case 'davent-minus': this.da.vent = clamp((this.da.vent || 0) - 0.05, 0, 1); return true;
      case 'fwiso-open': if (!this.fwiso) this.fwiso = { open: true, p: 1, t: null }; this.fwiso.open = true; this.fwiso.hold = false; this.fwiso.t = 1; return true;
      case 'fwiso-close': if (!this.fwiso) this.fwiso = { open: true, p: 1, t: null }; this.fwiso.open = false; this.fwiso.hold = false; this.fwiso.t = 0; return true;
      case 'fwiso-stop': if (!this.fwiso) this.fwiso = { open: true, p: 1, t: null }; this.fwiso.t = null; this.fwiso.hold = true; this.fwiso.open = this.fwiso.p > 0.02; return true;
      case 'drain-open': this.drain.mode = 'open'; return true;
      case 'drain-close': this.drain.mode = 'close'; return true;
      // 出力設定: 原作どおり 0.5% と 5% の 2 段(2026-12-16)
      case 'pset-plus': this.rx.pset = clamp(Math.round((this.rx.pset + 0.5) * 2) / 2, 0, 105); return true;
      case 'pset-minus': this.rx.pset = clamp(Math.round((this.rx.pset - 0.5) * 2) / 2, 0, 105); return true;
      case 'pset-plus5': this.rx.pset = clamp(Math.round((this.rx.pset + 5) * 2) / 2, 0, 105); return true;
      case 'pset-minus5': this.rx.pset = clamp(Math.round((this.rx.pset - 5) * 2) / 2, 0, 105); return true;
      case 'tcorr-on': this.rx.tcorr = true; return true;
      case 'tcorr-off': this.rx.tcorr = false; return true;
      case 'tcorr-toggle': this.rx.tcorr = !this.rx.tcorr; return true;
      case 'ascram-on': this.rx.ascram = true; return true;
      case 'ascram-off': this.rx.ascram = false; return true;
      case 'lube-start': tb.lube = true; return true;
      case 'lube-stop': if (tb.rpm > 50 && !this._byp('lube')) return '回っている間は止められない'; tb.lube = false; return true;
      case 'hyd-start': tb.hyd = true; return true;
      case 'hyd-stop': tb.hyd = false; return true;
      case 'tdrain-open': tb.drainOpen = true; return true;
      case 'tdrain-close': if (tb.drainOpen && tb.rpm > 500 && (g80 = this._gate80())) return g80; tb.drainOpen = false; return true;
      case 'auxst-open': tb.auxSt = true; return true;
      case 'auxst-close': tb.auxSt = false; return true;
      case 'gland-start': if (tb.auxSt === false) return '所内蒸気が来ていない';
        if (!tb.tgear && tb.rpm < 30) return 'ターニングが止まっている'; tb.gland = true; return true; // 止まった軸にグランド蒸気を当てると軸が曲がる
      case 'gland-stop': tb.gland = false; return true;
      case 'tgear-on': if (this.broken.tgear) return 'ターニング装置は故障中';
        if (tb.rpm > 30 && !this._byp('tgear')) return '回転数が高い';
        if (!tb.lube) return '潤滑油が止まっている';
        if (tb.rpm > 30) { this.breakEq('tgear', '破損 (回転中に投入)'); return true; }   // 回っている軸に歯車をかみ合わせると歯が欠ける
        tb.tgear = true; return true;
      case 'tgear-off': tb.tgear = false; return true;
      case 'rate-1': case 'rate-2': case 'rate-3': tb.rate = +a.slice(5); return true;
      case 'sc-auto': tb.auto = true; tb.rpmRef = tb.rpm; tb.pInt = 0; return true;
      case 'sc-man': tb.auto = false; return true;
      case 'tvsel-startup': if (tb.main && sim.thermalFrac > 0.2) return '熱出力 20% 超ではタービン起動弁へ戻せない'; tb.main = false; return true;
      case 'tvsel-main': if (!tb.main && (g80 = this._gate80())) return g80; tb.main = true; return true;   // 原作: 80 MW で主弁へ (圧力の条件なし。並列時の圧力が設定になるため 2026-12-16)
      case 'tpset-plus': tb.pset = clamp(Math.round((tb.pset + 0.05) * 100) / 100, 4, 8); return true;
      case 'tpset-minus': tb.pset = clamp(Math.round((tb.pset - 0.05) * 100) / 100, 4, 8); return true;
      case 'sync-on': if (tb.syncOn) return false; tb.syncOn = true; return true;
      case 'sync-off': if (!tb.syncOn) return false; tb.syncOn = false; return true;
      case 'avr-auto': if (tb.avr !== false) return false; tb.avr = true; return true;
      case 'avr-man': if (tb.avr === false) return false; tb.avr = false; return true;
      case 'exc-plus': tb.avr = false; tb.exc = clamp((tb.exc || 0) + 100, 0, 7000); return true;
      case 'exc-minus': tb.avr = false; tb.exc = clamp((tb.exc || 0) - 100, 0, 7000); return true;
      case 'hepa-byp-open': if (this.hepa.byp) return false; this.hepa.byp = true; return true;
      case 'hepa-byp-close': if (!this.hepa.byp) return false; this.hepa.byp = false; return true;
      case 'eccs-d-plus': this.eccs.d.set = clamp(this.eccs.d.set + 50, 1200, 1800); return true;
      case 'eccs-d-minus': this.eccs.d.set = clamp(this.eccs.d.set - 50, 1200, 1800); return true;
      case 'brk-close':
        if (tb.brk) return false;   // 既にその状態の操作は無効(計算側ガード)
        if (sim.turbineTripped) return 'タービンが止まっている';
        if (this.broken.gen) return '発電機は故障中';
        if (!tb.syncOn && !this._byp('sync')) return '同期検定器が切';
        if (tb.rpm < 2700 && !this._byp('sync')) return '回転数が低い';   // 除外して投入すると、下の非同期投入になる
        var slip = tb.rpm / 60 - this.gridHz;
        if (Math.abs(slip) > 0.15 || Math.abs(tb.phase) > 25) {
          tb.vib += 5; this.breakEq('gen', '非同期 投入'); sim.tripTurbine(); return true;
        }
        tb.brk = true; tb.pset = clamp(Math.round(sim.drumPressureMPa * 20) / 20, 4, 8); tb.pInt = 0;   // 原作: 投入した時の主蒸気圧力をそのまま圧力設定にする
        this._event('発電機 遮断器 投入'); return true;
      case 'brk-open':
        if (!tb.brk) return false;   // 既にその状態の操作は無効(計算側ガード)
        tb.brk = false; tb.rpm = 3000 + sim.electricMW / 1000 * 150; tb.rpmRef = 3000; tb.hold = 3000;
        this._event('発電機 遮断器 開放'); return true;
      case 'vp-start':
        if (this.broken.vp) return '空気抽出器は故障中';
        if (tb.auxSt === false) return '所内蒸気が来ていない';   // 駆動蒸気が無いと引けない
        // 蒸気噴射式の抽出器は、吐いた蒸気を復水で冷やして戻す(抽出器の冷却器)。復水が流れていないと使えない
        if (!this.cp.some(function (c, k) { return c.run && !self.broken['cp' + (k + 1)]; })) return '復水ポンプが止まっている';
        this.cond.vp = true; return true;
      case 'vp-stop': this.cond.vp = false; return true;
      case 'vb-open': this.cond.vbOpen = true; this.cond.vbHold = false; this.cond.vbT = 1; return true;
      case 'vb-close': this.cond.vbOpen = false; this.cond.vbHold = false; this.cond.vbT = 0; return true;
      case 'vb-stop': this.cond.vbT = null; this.cond.vbHold = true; this.cond.vbOpen = (this.cond.vbP || 0) > 0.02; return true;
      case 'dump-auto': this.dump.auto = true; return true;
      case 'dump-man': this.dump.auto = false; this.dump.man = clamp(this.sim.dumpFrac / 0.3 || 0, 0, 1); return true;
      case 'dumpset-plus': this.dump.set = clamp(Math.round((this.dump.set + 0.05) * 100) / 100, 2.4, 8); return true;
      case 'dumpset-minus': this.dump.set = clamp(Math.round((this.dump.set - 0.05) * 100) / 100, 2.4, 8); return true;
      case 'dump-plus': if (!this.dumpAvail) return this.broken.disk ? '復水器 破裂板は故障中' : '復水器の真空が低い';
        this.dump.auto = false; this.dump.man = clamp(this.dump.man + 0.05, 0, 1); return true;
      case 'dump-minus': this.dump.auto = false; this.dump.man = clamp(this.dump.man - 0.05, 0, 1); return true;
      case 'hepa-open': this.hepa.open = true; return true;
      case 'hepa-close': this.hepa.open = false; return true;
      case 'dw-start':
        if (this.dw.regen > 0) return '再生中';
        if (this.dw.cap <= 0) return '樹脂が尽きている';
        this.dw.run = true; return true;
      case 'dw-stop': this.dw.run = false; return true;
      case 'dw-regen':
        if (this.dw.regen > 0) return true;
        this.dw.run = false; this.dw.regen = 3600;
        this.money.regen += PRICE.regen; this.money.bal -= PRICE.regen; return true;
      case 'cg-start': this.cg.run = true; return true;
      case 'cg-stop': this.cg.run = false; return true;
      case 'cg-he-plus': this.cg.heSet = Math.round(clamp((this.cg.heSet == null ? this.cg.he : this.cg.heSet) + 0.05, 0.3, 0.9) * 100) / 100; return true;
      case 'cg-he-minus': this.cg.heSet = Math.round(clamp((this.cg.heSet == null ? this.cg.he : this.cg.heSet) - 0.05, 0.3, 0.9) * 100) / 100; return true;
      case 'rzm-extract':
        if (this.rzm.st !== 'connected') return '接続していない';
        if (this.cells[this.rzm.ch].b < 0) return 'このチャンネルは空';
        this.rzm.st = 'extracting'; this.rzm.t = 45; this.rzm.hold = 'spent'; return true;
      case 'rzm-load':
        if (this.rzm.st !== 'connected') return '接続していない';
        if (this.cells[this.rzm.ch].b >= 0) return '先に抜き取る';
        this.rzm.st = 'loading'; this.rzm.t = 45; this.rzm.hold = 'new'; return true;
      case 'rzm-detach':
        if (this.rzm.st !== 'connected') return '作業中';
        this.rzm.st = 'detaching'; this.rzm.t = 20; return true;
    }
    if ((m = /^hold-(\d+)$/.exec(a)) && HOLDS.indexOf(+m[1]) >= 0) {
      var hb = this.holdBlock(+m[1]); if (hb) return hb;
      tb.hold = +m[1]; return true;
    }
    if ((m = /^eccs-(start|stop)-(\d)$/.exec(a))) {
      var ep = this.eccs.p[num(2) - 1];
      if (ep.run === (m[1] === 'start')) return false;   // 既にその状態の操作は無効(計算側ガード)
      // 原作: 吸込弁 開、炉の圧力が 3.4 MPa(500 psig)未満の時は吐出弁 閉で起動する(空の系統へ一気に流れて過負荷になる)。自動起動はこの条件を見ない
      if (m[1] === 'start' && ep.inl === false) return '吸込弁が閉まっている';
      if (m[1] === 'start' && ep.out && sim.drumPressureMPa < 3.4) return '吐出弁を閉めてから起動する';
      ep.run = m[1] === 'start'; return true;
    }
    if ((m = /^eccs-(in|out)-(open|close|stop)-(\d)$/.exec(a))) {
      if (m[2] === 'stop') stopValve(this.eccs.p[num(3) - 1], m[1]);
      else moveValve(this.eccs.p[num(3) - 1], m[1], m[2] === 'open');
      return true;
    }
    if ((m = /^sdc-(start|stop)-(\d)$/.exec(a))) {
      if (this.sdc[num(2) - 1].run === (m[1] === 'start')) return false;   // 既にその状態の操作は無効(計算側ガード)
      if (m[1] === 'start' && this.broken['sdc' + m[2]]) return '熱交換器 ' + m[2] + ' は故障中';
      if (m[1] === 'start' && !this.sdc[num(2) - 1].inl) return '入口弁が閉まっている';   // 原作: 吸込 開・吐出 閉で起動し、起動後に吐出を開く
      if (m[1] === 'start' && this.sdc[num(2) - 1].out) return '出口弁を閉めてから起動する';
      this.sdc[num(2) - 1].run = m[1] === 'start'; return true;
    }
    if ((m = /^sdc-(in|out)-(open|close|stop)-(\d)$/.exec(a))) {
      if (m[2] === 'stop') stopValve(this.sdc[num(3) - 1], m[1]);
      else moveValve(this.sdc[num(3) - 1], m[1], m[2] === 'open');
      return true;
    }
    if ((m = /^pol-(use|regen|open|close|stop)-([AB])$/.exec(a))) {
      var k = m[2] === 'A' ? 0 : 1, o = 1 - k;
      if (m[1] === 'use' || m[1] === 'open') { if (this.pol[k].regen > 0) return '再生中'; this.pol[k].use = true; this.pol[k].vT = 1; if (m[1] === 'use') { this.pol[o].use = false; this.pol[o].vT = 0; } return true; }
      if (m[1] === 'close') { this.pol[k].use = false; this.pol[k].vT = 0; return true; }
      if (m[1] === 'stop') { this.pol[k].vT = null; this.pol[k].use = (this.pol[k].vP || 0) > 0.02; return true; }
      if (this.pol[k].regen > 0) return true;
      this.pol[k].regen = 1800; this.pol[k].use = false; this.pol[k].vT = 0;
      this.money.regen += PRICE.regen; this.money.bal -= PRICE.regen; return true;
    }
    if ((m = /^rzm-connect-(\d+)$/.exec(a))) {
      var ch = num(1);
      if (!this.cells[ch]) return false;
      if (this.rzm.st !== 'idle') return '燃料交換機は使用中';
      this.rzm.st = 'connecting'; this.rzm.t = 20; this.rzm.ch = ch; return true;
    }
    if ((m = /^rep-open-([a-z0-9]+)$/.exec(a)) && EQUIP[m[1]]) {
      // 機器の状態の一覧で窓を押した: 壊れているのに報告が残っていなければ(12 件を超えて消えた)、報告を作り直す。選ぶのは画面の側
      var oe = m[1];
      if (!this.broken[oe] || this.reports.some(function (x) { return x.eq === oe && x.st !== 'done'; })) return true;
      this.reports.unshift({ id: ++this.repSeq, t: sim.t, eq: oe, what: '故障', st: 'new', left: 0, by: '' });
      if (this.reports.length > 12) this.reports.pop();
      return true;
    }
    if ((m = /^repair-([a-z0-9]+)$/.exec(a)) && EQUIP[m[1]]) {
      // HEPA の盤の「交換」など: 報告が無ければ作って、作業依頼を出す。HEPA は故障していなくても交換できる
      var eq = m[1], rep = null;
      this.reports.forEach(function (x) { if (x.eq === eq && x.st === 'new' && !rep) rep = x; });
      if (this.reports.some(function (x) { return x.eq === eq && x.st === 'fixing'; })) return '修理中';
      if (!rep) {
        if (!this.broken[eq] && eq !== 'hepa') return '故障していない';
        rep = { id: ++this.repSeq, t: sim.t, eq: eq, what: '交換', st: 'new', left: 0, by: '' };
        this.reports.unshift(rep); if (this.reports.length > 12) this.reports.pop();
      }
      return this.act('work-req-' + rep.id);
    }
    if ((m = /^work-req-(\d+)$/.exec(a))) {
      var q = null; this.reports.forEach(function (x) { if (x.id === num(1)) q = x; });
      if (!q || q.st !== 'new') return true;
      if (this._workBlock(q.eq)) return this._workBlock(q.eq);
      q.st = 'fixing'; q.by = 'req'; q.left = repairT(q.eq);
      this.money.repair += PRICE.contractor; this.money.bal -= PRICE.contractor;
      this._event(eqName(q.eq) + ' 作業依頼');
      return true;
    }
    if ((m = /^fix-(self|con)-(\d+)$/.exec(a))) {
      var r = null; this.reports.forEach(function (x) { if (x.id === num(2)) r = x; });
      if (!r || r.st !== 'new') return true;
      if (this._workBlock(r.eq)) return this._workBlock(r.eq);
      r.st = 'fixing'; r.by = m[1]; r.left = m[1] === 'self' ? 2400 : 900;
      var cost = m[1] === 'self' ? PRICE.self : PRICE.contractor;
      this.money.repair += cost; this.money.bal -= cost;
      this._event(eqName(r.eq) + (m[1] === 'self' ? ' 直営修理 開始' : ' 外注修理 依頼'));
      return true;
    }
    return false;
  };

  // ---- 画面用の値 (マルチプレイのゲストにもこれを送る)
  BOP.prototype.getState = function () {
    var self = this, sim = this.sim;
    var bsum = 0, cnt = 0, margin = 0;
    ['mcp', 'fw', 'sdc'].forEach(function (g) { self[g].forEach(vInit); });
    var cells = this.cells.map(function (c) {
      if (c.b >= 0) { bsum += c.b; cnt++; margin += clamp(1 - c.b / B_LIMIT, 0, 1); }
      return Math.round(c.b * 10) / 10;
    });
    return {
      role: this.role, fuelFreeze: this.fuelFreeze,
      mcp: this.mcp.map(function (m) { return { inl: m.inl, out: m.out, run: m.prev, inP: m.inP, outP: m.outP, inT: m.inT, outT: m.outT }; }), mcpEff: this.mcpEff, mcpVib: this.mcpVib || 0, acOff: !!this.acOff,   // run: 前の 1 歩で実際に回っていたか(表示用)
      msivP: this._msP(),
      fw: this.fw.map(function (f) { return { run: f.run, inl: f.inl, out: f.out, inP: f.inP, outP: f.outP, inT: f.inT, outT: f.outT, rec: f.rec || 0 }; }), fwEff: this.fwEff || 0,
      cvMove: this.cvMove ? Object.assign({}, this.cvMove) : null, vstk: Object.assign({}, this.vstk), vtq: Object.assign({}, this.vtq), vact: Object.assign({}, this.vact), crew: this.crew ? Object.assign({}, this.crew) : null, air: this.air ? JSON.parse(JSON.stringify(this.air)) : null, pumpWarn: this._pumpWarn(),
      cp: this.cp.map(function (c) { return c.run; }), cw: this.cw.map(function (c) { return c.run; }), cpV: this.cp.map(function (c) { return { pos: c.vP == null ? (c.run ? 1 : 0) : c.vP, go: c.vT == null ? null : c.vT }; }), cwV: this.cw.map(function (c) { return { pos: c.vP == null ? (c.run ? 1 : 0) : c.vP, go: c.vT == null ? null : c.vT }; }), mu: this.mu.map(function (c) { return c.run; }),
      cst: this.cst.slice(), dw: Object.assign({ flow: this.dwFlow || 0 }, this.dw), hw: { level: this.hw.level, auto: this.hw.auto, valve: this.hw.valve, set: this.hw.set || 0, ovf: this.hw.ovf || 0 }, fwiso: Object.assign({ open: true, p: 1, t: null }, this.fwiso), msByp: Object.assign({ p: 0, t: null }, this.msByp), msDrn: Object.assign({ p: 0, t: null }, this.msDrn), fwMfv: Object.assign({ p: 0, t: null }, this.fwMfv), fwVent: Object.assign({ p: 0, t: null }, this.fwVent), fill: Object.assign({ a: 0, ph: 0, bind: false, vent: 0 }, this.fill), msWarm: Object.assign({ warm: 1, pDn: 0, dp: 0, hammer: 0, tempC: 285 }, this.msWarm), hwRej: this.hwRej || 0, daRej: this.daRej || 0,
      cpFlow: this.cpFlow || 0, mkFlow: this.mkFlow || 0, muFailT: this.muFailT || 0,
      pol: this.pol.map(function (q) { return { use: q.use, cap: q.cap, regen: q.regen, vP: q.vP == null ? (q.use ? 1 : 0) : q.vP, vT: q.vT == null ? null : q.vT }; }), conductivity: this.conductivity,
      da: Object.assign({}, this.da), lvl: Object.assign({}, this.lvl),
      eccs: { p: this.eccs.p.map(function (q) { return q.run; }), d: Object.assign({}, this.eccs.d), vMode: this.eccs.vMode, vPos: this.eccs.vPos, flow: this.eccs.flow },
      sdc: this.sdc.map(function (q) { return Object.assign({}, q); }), sdcFlow: (this.sdcFlow || [0, 0]).slice(),
      eccsV: this.eccs.p.map(function (q) { return { inl: q.inl !== false, out: q.out !== false, inP: q.inP, outP: q.outP, inT: q.inT, outT: q.outT }; }),
      drain: Object.assign({}, this.drain), rx: Object.assign({}, this.rx), byp: Object.assign({}, this.byp),
      tb: Object.assign({}, this.tb), cond: Object.assign({}, this.cond), cwN: this.cwN || 0, lvlInd: sim.drumLevel + sim.swell, dumpAvail: this.dumpAvail !== false,
      dump: Object.assign({}, this.dump), dumpFrac: sim.dumpFrac || 0, gridHz: this.gridHz,
      hepa: Object.assign({}, this.hepa), cg: Object.assign({}, this.cg),
      cells: cells, xy: this.cells.map(function (c) { return c.y * GRID_N + c.x; }),
      peak0: this.peak0 || 1, avgBurn: cnt ? bsum / cnt : 0, margin: cnt ? margin / this.cells.length : 0, peaking: this.peaking || 1, overLimit: this.overLimit || 0,
      rel: this.cells.map(function (c) { return Math.round((c.rel || 0) * 100) / 100; }),
      rzm: Object.assign({}, this.rzm), newStock: this.newStock, spent: this.spent, refuelToday: this.refuelToday,
      money: Object.assign({}, this.money), broken: Object.assign({}, this.broken),
      reports: this.reports.map(function (r) { return Object.assign({ name: eqName(r.eq) }, r); }),
      burnPcm: this.burnPcm || 0, spd: Object.assign({}, this.spd || {}),
      loopFlow: (this.loopFlow || [0, 0]).slice(),   // ループごとの流量(定格の 1 台分が単位)
      // 分離器 4 基の、平均からのずれ(水位 [水位の単位]・圧力 [MPa])と、ループごとの発熱の割合(_drums)
      drums: this.dr ? { lv: this.dr.lv.slice(), dp: this.dr.dp.slice(), q: this.dr.q.slice(), loop: this.dr.loop.slice() } : { lv: [0, 0, 0, 0], dp: [0, 0, 0, 0], q: [0.5, 0.5], loop: [0, 0] }
    };
  };

  // 壊れかけているポンプ (警報に出す): [機器, 'cav' か 'dead']
  BOP.prototype._pumpWarn = function () {
    var o = [], self = this;
    [['mcp', this.mcp], ['fw', this.fw]].forEach(function (g) { g[1].forEach(function (q, i) {
      var id = g[0] + (i + 1); if (self.broken[id]) return;
      if (q.sW) o.push([id, 'cav']); if (q.dW) o.push([id, 'dead']);
    }); });
    return o;
  };

  BOP.prototype.serialize = function () {
    var o = {};
    for (var k in this) {
      if (!Object.prototype.hasOwnProperty.call(this, k) || k === 'sim' || k === '_pumps') continue;
      o[k] = this[k];
    }
    return JSON.parse(JSON.stringify(o));
  };
  function restore(sim, saved) {
    var b = new BOP(sim, 'rated', { role: saved.role });
    for (var k in saved) if (Object.prototype.hasOwnProperty.call(saved, k)) b[k] = saved[k];
    b.sim = sim;
    b._apply();
    return b;
  }

  // 異常 (警報の帯・記録・警報の画面用)
  function alarmsOf(st) {
    var a = [];
    function add(id, tag, value) { a.push({ id: id, tag: tag, value: value || '' }); }
    if (st.mcpVib > 4.5) add('MCP_VIB', '31-01', '主循環ポンプ 振動 高');
    if (st.acOff) add('AC_LOSS', '52-01', '所内電源 喪失');
    if (st.air && st.air.low) add('IA_LO', '47-21', '計装空気圧 低');
    if (st.air && st.air.lost) add('IA_LOST', '47-25', '計装空気 喪失');
    (st.pumpWarn || []).forEach(function (w) { add('PW_' + w[1] + '_' + w[0], eqName(w[0]), w[1] === 'cav' ? 'キャビテーション' : '締切運転'); });
    Object.keys(st.vtq || {}).forEach(function (id) { if (st.vtq[id].ot) add('VTQ_' + id, valveName(id), '過トルク トリップ'); });
    Object.keys(st.vstk || {}).forEach(function (id) { add('VSTK_' + id, valveName(id), '弁 固着'); });
    if (st.fill && st.fill.bind) add('AIR_BIND', '42-27', '給水ポンプ 空気噛み');
    if (st.msWarm && st.msWarm.therm) add('MS_THERM', '51-26', '主蒸気管 昇温率 高');
    if (st.msWarm && st.msWarm.hammer > 0.2) add('WATER_HAMMER', '52-22', '主蒸気管 ウォーターハンマー');
    if (st.hw.level < -200) add('HW_LO', '42-02', 'ホットウェル 水位 低');
    if (st.hw.level > 200) add('HW_HI', '42-02', 'ホットウェル 水位 高');
    if (st.da.level < 1.0) add('DA_LO', '44-02', '脱気器 水位 低');
    if (st.da.level > 2.9) add('DA_HI3', '44-02H3', '脱気器 水位 高高高');
    else if (st.da.level > 2.7) add('DA_HI2', '44-02H2', '脱気器 水位 高高');
    else if (st.da.level > 2.5) add('DA_HI1', '44-02H1', '脱気器 水位 高');
    if (st.lvlInd != null) {
      if (st.lvlInd > 0.45) add('LVL_HI3', '23-14H3', '分離器 水位 高高高');
      else if (st.lvlInd > 0.35) add('LVL_HI2', '23-14H2', '分離器 水位 高高');
      else if (st.lvlInd > 0.25) add('LVL_HI1', '23-14H1', '分離器 水位 高');
      if (st.lvlInd < -0.70) add('LVL_LO3', '23-14L3', '分離器 水位 低低低');
      else if (st.lvlInd < -0.30 && st.lvlInd >= -0.55) add('LVL_LO1', '23-14L1', '分離器 水位 低');
    }
    if (st.dw && st.dw.tank < 0.2) add('DW_LO', '40-02', '純水タンク 低');
    if (st.dw && st.dw.cond > 0.5) add('DW_COND', '40-04', '純水 導電率 高');
    if (st.cst[0] + st.cst[1] < 0.4) add('CST_LO', '41-01', '復水貯蔵タンク 低');
    if (st.cond.vac < 70 && st.tb.rpm > 500) add('VAC_LO', '55-02', '真空 低');
    if (st.tb.vib > 5) add('TB_VIB', '52-22', '振動 大');
    if (Math.abs(st.tb.dexp) > 2.2) add('TB_DEXP', '52-23', '伸び差 大');
    if (st.tb.bearingT > 90) add('TB_BRG', '52-24', '軸受 温度 高');
    if (st.conductivity > 1.0) add('COND_HI', '43-01', '導電率 高');
    if (st.conductivity >= 1.2) add('PH_LO', '43-02', '復水 pH 低');   // pH 8.5 以下(盤の pH は導電率から 9.3 − 0.8 × (導電率 − 0.2))
    if (st.muFailT > 0) add('MU_FAIL', '40-05', '補給水ポンプ 起動失敗');
    if (st.hepa.dp > 2.0) add('HEPA_DP', '62-02', 'HEPA 差圧 高');
    if (st.cg && st.cg.tgr > 700) add('GR_TEMP', '63-02', '黒鉛 温度 高');
    if (st.cg && st.cg.moist > 1.0) add('CG_MOIST', '63-03', 'カバーガス 湿分 高');
    if (st.hepa.rad > 5.0) add('RAD_HHH', '62-03H3', '放射線 高高高');
    else if (st.hepa.rad > 3.0) add('RAD_HH', '62-03H2', '放射線 高高');
    else if (st.hepa.rad > 1.0) add('RAD_HI', '62-03', '放射線 高');
    if (st.eccs.flow > 0.005) add('ECCS_INJ', '61-01', 'ECCS 注入');
    if (st.eccs.vMode !== 'auto') add('ECCS_MAN', '61-02', 'ECCS 自動 でない');
    if (st.eccs.d && st.eccs.d.run && st.eccs.d.rpm > 1600) add('DG_OVSP', '61-03', 'ECCS ディーゼル 回転 高');
    if (st.tb.brk && st.tb.exc > 6000) add('GEN_EXC_HI', '54-05H', '励磁 高');
    if (st.tb.brk && st.tb.mvar < -300) add('GEN_EXC_LO', '54-05L', '励磁 低');
    if (st.hepa.byp) add('HEPA_BYP', '62-01B', 'HEPA バイパス 開');
    if (st.peaking > st.peak0 + 0.1) add('FUEL_PEAK', '13-24', '出力分布 偏り');
    if (st.overLimit > 0) add('BURN_LIM', '13-01', '燃焼度 上限');
    Object.keys(st.vact || {}).forEach(function (id) { add('VACT_' + id, valveName(id), '弁 駆動部 故障'); });
    Object.keys(st.broken).forEach(function (id) { if (id !== 'grid' && id.slice(0, 2) !== 'v-') add('EQ_' + id, eqName(id), '故障'); });
    return a;
  }

  var api = {
    create: function (sim, icId, opts) { return new BOP(sim, icId, opts); },
    restore: restore, alarmsOf: alarmsOf, eqName: eqName, VF: VF, STROKE: STROKE,
    BOP: BOP, GRID_N: GRID_N, B_LIMIT: B_LIMIT, HOLDS: HOLDS, REPAIR_LIST: REPAIR_LIST, EQUIP: EQUIP, ROLES: ROLES, PRICE: PRICE, F: F
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.RbmkBOP = api;
})(typeof window !== 'undefined' ? window : globalThis);
