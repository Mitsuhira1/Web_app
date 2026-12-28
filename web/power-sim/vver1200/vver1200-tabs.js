/* 6号機 VVER-1200 サブタブ (核計装・保護 / 1次系・SG / タービン・復水器 / 記録・保守) を 4・5号機と同じ密度の盤にする。
 * 盤部品は 4・5号機と同じ: 銘板・目盛付き帯指示計 (edgemeter.js)・照光押ボタン・7セグ窓・丸計器 (PPDial)・同期検定器・調節計 (PPSMA)・多軸目盛付き記録計。
 * 復水・純水・脱気器・循環水は全号機共通の PPBopCommon.createFeedCond を VVER-1200 の蒸気・給水流量で動かす。タービン補機はこのファイルのモデル。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.vverSim && window.vverSim(); };
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, t, dt, tau) { return v + (t - v) * (1 - Math.exp(-dt / tau)); }
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  var icId = (new URLSearchParams(location.search).get('ic')) || 'rated';
  var cold = icId === 'cold';
  var RATED_TPH = 1790 * 3.6, RPM = 3000, MWT = 3212;

  /* ---------------- モデル ---------------- */
  var fc = window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 4, cwRated: 4, cold: cold, daRatedP: 0.69, hwCtl: true });
  function initM(cold) { return {
    lube: { run: !cold, p: cold ? 0 : 0.15 }, ehc: { run: !cold, p: cold ? 0 : 4.5 },
    drainOpen: cold, auxSt: !cold, gland: { run: !cold, p: cold ? 0 : 0.03 },
    tgear: false, tgRpm: 0, avr: !cold,
    vib: cold ? 0.4 : 1.2, dexp: cold ? 0 : 0.4, brgT: cold ? 25 : 64, metT: cold ? 30 : 270, phase: 0
  }; }
  var M = initM(cold);
  Object.defineProperty(M, 'fc', { get: function () { return fc.state; } });
  if (window.PPDrive) PPDrive.wrap(M);
  // 初期条件を選び直した時は、補機も新しい計算の状態に合わせて初めの状態に戻す
  function resetAux(sim) { cold = !!(sim.ic && sim.ic.id === 'cold'); Object.assign(M, initM(cold)); if (window.PPDrive) PPDrive.reset(M); fc.restore(window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 4, cwRated: 4, cold: cold, daRatedP: 0.69, hwCtl: true }).serialize()); }
  var cwSim = null, cwLast = false;
  // 計算 (engine-vver1200.js) へ渡す: 循環水の台数・復水器に溜まった空気・脱気器・タービンの油・励磁
  function feedEngine(sim, r) {
    var a = sim.aux || (sim.aux = { airKPa: 0 });
    a.cwN = fc.state.cond.cw.reduce(function (n, c) { return n + (window.PPDrive ? PPDrive.f(c, 'run') : +c.run); }, 0); if (r) a.airKPa = r.airKPa;
    a.daLevel = fc.state.da.level; a.daP = fc.state.da.press; a.oilOk = M.lube.p > 0.08; a.ehcOk = M.ehc.p > 2.5; a.avrOk = M.avr;
  }
  function step(dt) {
    var sim = S(), g = sim.getState();
    var stTph = g.steamFlow * 3.6, fwTph = g.feedFlow * 3.6;
    var cwN = fc.state.cond.cw.filter(function (c) { return c.run; }).length;
    if ((cwN > 0) !== !!sim.cwOn) {
      // 主操作盤の 循環水 入/切 や母線の電圧低下で変わった時はポンプ側を合わせ、復水器の盤のポンプで変わった時はエンジン側を合わせる
      if (sim === cwSim && !!sim.cwOn !== cwLast) fc.state.cond.cw.forEach(function (c) { c.run = !!sim.cwOn; });
      else sim.setCW(cwN > 0);
    }
    cwSim = sim; cwLast = !!sim.cwOn;
    sim.cwRun = sim.cwOn ? fc.state.cond.cw.map(function (c) { return !!c.run; }) : null;
    if (sim._fhas && sim._fhas('sbo')) fc.state.cp.forEach(function (c) { c.run = false; });   // 全交流電源喪失: 復水ポンプも止まる
    // 復水器に入るのはタービンの排気と БРУ-К の蒸気。大気へ出した分 (БРУ-А・安全弁) は戻らない。空気抽出器は復水ポンプの水で冷やすので、復水ポンプが全部止まると効かない
    var drv = window.PPDrive ? PPDrive.begin(M, PPDrive.DEV.m710) : null;   // 起動・開閉の途中の補機(js/drive.js)
    if (S().pvPos) fc.state.cond.vbOpen = S().pvPos('vb') > 0.1;
    var r = fc.step(dt, { sim: sim, cwGuard: true, steamFlowTph: Math.min(stTph, g.condFlow * 3.6), feedFlowTph: fwTph, auxSt: M.auxSt, bypassFlowTph: 0, airOnly: true, gland: M.gland.p > 0.01, vpBroken: !fc.state.cp.some(function (c) { return c.run; }) });
    M.lube.p = relax(M.lube.p, M.lube.run ? 0.15 : 0, dt, 4);
    M.ehc.p = relax(M.ehc.p, M.ehc.run ? 4.5 : 0, dt, 6);
    M.gland.p = relax(M.gland.p, M.gland.run && M.auxSt ? 0.03 : 0, dt, 8);
    feedEngine(sim, r);
    if (g.rpm < 10) M.tgRpm = M.tgear && M.lube.run ? Math.min(4, M.tgRpm + 0.1 * dt) : Math.max(0, M.tgRpm - 0.07 * dt);
    else M.tgRpm = 0;
    var rpm = Math.max(g.rpm, M.tgRpm);
    M.vib = relax(M.vib, 0.4 + rpm / RPM * 0.8 + (M.lube.p < 0.08 && rpm > 50 ? 6 : 0) + (Math.abs(rpm - 1650) < 150 ? 1.6 : 0), dt, 5);
    M.brgT = relax(M.brgT, 25 + rpm / RPM * 39 + (M.lube.p < 0.08 && rpm > 50 ? 80 : 0), dt, 60);
    M.metT = relax(M.metT, g.rpm > 100 || g.steamFlow > 50 ? 160 + 110 * clamp(g.steamFlow / 1790, 0, 1) : 30, dt, 900);   // 飽和蒸気タービン (約 285 ℃)
    M.dexp = relax(M.dexp, (M.metT - 30) / 240 * 0.4 - (M.gland.p < 0.01 && g.vacuum > 50 ? 1.2 : 0), dt, 300);
    M.phase = (M.phase + (g.brk ? 0 : (g.rpm / RPM * 50 - 50) * 360 * dt)) % 360;
    if (window.PPDrive) PPDrive.end(M, PPDrive.DEV.m710, drv, dt);
    return r;
  }

  /* ---------------- 盤の部品 (4号機と同じ) ---------------- */
  function strip(tno, name, k, lo, hi, unit, rz) {
    return '<div class="strip"><span class="nm"><span class="tno">' + tno + '</span>' + name + '</span><div class="bar" data-range="' + lo + ',' + hi + '">' + (rz || '') +
      '<div class="mk" data-bm="' + k + '" data-lo="' + lo + '" data-hi="' + hi + '"></div></div><span class="dig val"><span data-bv="' + k + '">0</span><span class="unit">' + unit + '</span></span></div>';
  }
  function rzL(p) { return '<div class="rz lft" style="left:0;width:' + p + '%"></div>'; }
  function rzH(p) { return '<div class="rz" style="left:' + p + '%;right:0"></div>'; }
  // 配管操作の図で動かす弁の、開・閉の灯(押せない)。弁の操作は配管操作の 1 か所だけ(1号機と同じ)
  function vcell(lab, a1, o1, a2, o2) {
    return '<div><span class="lab">' + lab + '</span><span class="ind sq vl" data-lens="rd" data-vl="' + a1 + '" data-bo="' + o1 + '">開</span><span class="ind sq vl" data-lens="gn" data-vl="' + a2 + '" data-bo="' + o2 + '">閉</span></div>';
  }
  function cell(lab, a1, t1, o1, a2, t2, o2, dig, unit, lens) {
    return '<div><span class="lab">' + lab + '</span><button data-bact="' + a1 + '"' + (lens ? ' data-lens="gn"' : '') + ' data-bo="' + o1 + '">' + t1 + '</button>' +
      '<button data-bact="' + a2 + '"' + (lens ? ' data-lens="rd"' : '') + ' data-bo="' + o2 + '">' + t2 + '</button>' +
      (dig ? '<span class="dig"><span data-bv="' + dig + '">0</span><span class="unit">' + unit + '</span></span>' : '') + '</div>';
  }
  function ttl(t, tag, extra) { return '<div class="pttl"><span class="mp">' + t + '</span><span class="tagplate">' + tag + '</span>' + (extra || '') + '</div>'; }
  function rec(id, tag, pens, below) {   // 小さい記録計(左に札と凡例、右に紙)
    return '<div class="panel mrecp' + (below ? '' : ' cap') + '"><div class="mrec"><div class="mrecl">' + ttl('記録計', tag) + '<div class="tleg">' + pens.map(function (p) { return '<span class="lab"><i style="background:' + p[1] + '"></i>' + p[0] + '</span>'; }).join('') +
      '</div></div><div class="mrecb"><div class="tbox"><canvas id="' + id + '"></canvas></div></div></div>' + (below || '') + '</div>';
  }
  function ann(tag, it) {
    return '<div class="panel grow">' + ttl('警報窓', tag) + '<div class="anng">' + it.map(function (a) { return '<span data-bo="' + a[1] + '"' + (/АЗ 作動|スクラム|SDS. 作動|トリップ|RSS 作動|^ПЗ|УПЗ/.test(a[0]) ? ' class="rd"' : '') + '>' + a[0].replace(/ (?![A-Za-z0-9(])|(?<![A-Za-z0-9)]) /g, '') + '</span>'; }).join('') + '</div></div>';
  }
  function ind(t, bo, lens) { return '<span class="ind sq" data-lens="' + (lens || 'am') + '" data-bo="' + bo + '">' + t + '</span>'; }
  function kv(lab, k, unit) { return '<span class="lab">' + lab + '</span><span class="dig"><span data-bv="' + k + '">0</span>' + (unit ? '<span class="unit">' + unit + '</span>' : '') + '</span>'; }
  function nrun(k) { return '<span class="nrun"><span class="lab">運転</span><span class="dig" data-cells="2"><span data-bv="' + k + '">0</span><span class="unit">台</span></span></span>'; }
  function rod3(lab, k) { var o = k === 'seq' ? 'sq' : k; return '<div><span class="lab">' + lab + '</span><span class="brow b3"><button data-bact="' + k + '-in" data-bo="' + o + 'I">挿入</button><button data-bact="' + k + '-stop">停止</button><button data-bact="' + k + '-out" data-bo="' + o + 'O">引抜</button></span></div>'; }
  var i;

  /* ---- 核計装・反応度 ---- */
  var nis = '<div class="c8v"><div class="vgrid g3c">';
  nis += '<div class="col"><div class="panel fix">' + ttl('起動領域 (中性子源領域)', '13-31') + strip('13-32', 'ИД-1 計数率', 'su1', 0, 6, 'lg cps', rzH(90)) + strip('13-33', 'ИД-2 計数率', 'su2', 0, 6, 'lg cps', rzH(90)) +
    '<div class="fz">' + kv('計数', 'suC', 'cps') + kv('起動率', 'sur', 'dpm') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('出力領域 (電離箱)', '13-34') + strip('13-35', 'АКНП-1 対数出力', 'icD', -7, 1, 'lg', rzH(92)) + strip('13-36', 'АКНП-2 対数出力', 'icE', -7, 1, 'lg', rzH(92)) +
    strip('13-37', 'АКНП-3 対数出力', 'icF', -7, 1, 'lg', rzH(92)) + '<div class="fz">' + kv('対数率', 'lr', '%/s') + kv('周期', 'per', 's') + '</div></div>';
  nis += '<div class="panel grow">' + ttl('炉内計装 СВРК (ДПЗ)', '13-41');
  ['中心', '中間', '外周', '最外周'].forEach(function (z, j) { nis += strip('13-4' + (j + 2), 'ДПЗ ' + z, 'zp' + j, 0, 125, '%', rzH(86)); });
  nis += '<div class="fz">' + kv('熱出力', 'thMW', 'MW') + kv('崩壊熱', 'dH', 'MW') + '</div></div>' + ann('13-82', [['АКНП<br>出力 高', 'anN1'], ['周期 短', 'anN2'], ['対数率 高', 'anN3'], ['ИД 計数率 高', 'anN4'], ['АРМ 切', 'anN5'], ['ホウ素 補給中', 'anN6'], ['希釈中', 'anN7'], ['АЗ 作動', 'anN8']]) + '</div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('反応度 内訳', '13-51') + strip('13-52', '制御棒', 'rRod', -12000, 0, 'pcm') + strip('13-53', 'ホウ酸', 'rB', -12000, 0, 'pcm') +
    strip('13-54', 'Xe', 'rXe', -4000, 0, 'pcm') + strip('13-55', '燃料温度', 'rFu', -3000, 0, 'pcm') + strip('13-56', '減速材温度', 'rMo', -3000, 0, 'pcm') +
    strip('13-57', '合計', 'rTot', -500, 500, 'pcm') + '</div>';
  nis += '<div class="panel fix">' + ttl('ホウ酸 調整 (補給 ТК)', '13-61') + strip('13-62', 'H3BO3 濃度', 'bor', 0, 16, 'g/kg', rzL(6)) +
    '<div class="pps-cells winb">' + cell('補給', 'mk-dil', '希釈', 'mkD', 'mk-bor', 'ホウ酸', 'mkB', 'bRate', 'g/kg/h') +
    '<div><span class="lab">補給 停止</span><span class="brow b2"><button data-bact="mk-off" data-bo="mkO">停止</button></span></div>' +
    '<div><span class="lab">補給 流量</span><span class="brow b3"><button data-bact="mkr-1" data-bo="mr1">小</button><button data-bact="mkr-2" data-bo="mr2">中</button><button data-bact="mkr-3" data-bo="mr3">大</button></span></div></div></div>';
  nis += rec('c8trN', '13-81', [['中性子出力 (lg)', '#b8321f'], ['中性子出力', '#27407e'], ['Xe', '#2d7a36'], ['第 10 群', '#8a5a14']], PPPrLamps.html(['АКНП-1', 'АКНП-2', 'АКНП-3'])) + '</div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('制御棒 СУЗ 12 群 (引抜)', '13-71');
  for (i = 0; i < 12; i++) nis += strip('13-7' + String.fromCharCode(65 + i), '第 ' + (i + 1) + ' 群', 'g' + i, 0, 100, '%', i === 9 ? rzL(10) : '');
  nis += '<div class="pps-cells">' + rod3('第 10 群', 'g10') + rod3('順送り', 'seq') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('出力自動調整器 АРМ', '13-10') + '<div class="pps-cells">' +
    '<div><span class="lab">АРМ</span><button data-bact="arm-off" data-bo="armOff">切</button><button data-bact="arm-on" data-bo="armOn">入</button></div>' +
    '<div><span class="lab">モード</span><button data-bact="arm-n" data-bo="armN">N</button><button data-bact="arm-t" data-bo="armT">T</button></div></div>' +
    strip('13-14', '出力目標', 'pSet', 0, 110, '%') + '</div>' + PPSHold.panel() + '</div>';
  nis += '</div></div>';

  /* ---- 1次系・加圧器 ---- */
  var pri = '<div class="c8v"><div class="vgrid g3p">';
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次冷却材ポンプ ГЦН', '31-10', nrun('pN')) + strip('31-02', '1 次 流量', 'flow', 0, 120, '%', rzL(25)) + '<div class="pps-cells winb c4">';
  for (i = 0; i < 4; i++) pri += cell('ГЦН-' + (i + 1), 'gcn-start-' + i, '起動', 'pon' + i, 'gcn-stop-' + i, '停止', 'poff' + i, 'prpm' + i, 'rpm', 1);
  pri += '</div></div>';
  pri += '<div class="panel fix">' + ttl('ГЦН 電動機', '31-61') + '<div class="lp4"><span></span>';
  for (i = 1; i <= 4; i++) pri += '<span class="lh">ГЦН-' + i + '</span>';
  [['A', 'A', '電動機 電流'], ['B', '℃', '軸受 温度'], ['S', '℃', 'シール 温度']].forEach(function (r) {
    pri += '<span class="lab">' + r[2] + '</span>';
    for (var j = 0; j < 4; j++) pri += '<span class="dig"><span data-bv="m' + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
  });
  pri += '</div></div>';
  pri += '<div class="panel grow">' + ttl('1 次冷却材', '31-11') + strip('31-12', '炉入口', 'tIn', 260, 340, '℃', rzH(85)) + strip('31-13', '炉出口', 'tOut', 260, 340, '℃', rzH(88)) +
    strip('31-14', '冷却材 平均', 'tCool', 260, 340, '℃', rzH(86)) + strip('31-15', 'サブクール', 'sub', 0, 50, '℃', rzL(10)) + strip('31-16', '1 次 圧力', 'p1', 12, 18, 'MPa', rzL(45) + rzH(95)) +
    '<div class="fz">' + kv('SG 伝熱 計', 'qSgT', 'MW') + kv('熱出力', 'thMW', 'MW') + '</div></div>' + ann('31-52', [['ГЦН 停止', 'anP1'], ['炉出口 温度 高', 'anP2'], ['サブクール 低', 'anP3'], ['1 次 流量 低', 'anP4'], ['余熱除去 運転', 'anP5'], ['崩壊熱 除去 中', 'anP6'], ['冷却材 温度 高', 'anP7'], ['燃料 温度 高', 'anP8']]) + '</div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('加圧器 (1 次圧・水位制御)', '33-10') + strip('33-02', '1 次 圧力', 'p1', 12, 18, 'MPa', rzL(45) + rzH(95)) + strip('33-03', '加圧器 水位', 'pzL', 0, 100, '%', rzL(20) + rzH(80)) +
    strip('33-04', 'ヒータ 出力', 'pzH', 0, 100, '%') + strip('33-05', 'スプレイ弁', 'pzS', 0, 100, '%') + strip('33-06', '充てん', 'chg', 0, 100, '%') +
    '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells"><div><span class="lab">圧力制御</span><button data-bact="pz-m" data-bo="pzM">手動</button><button data-bact="pz-a" data-bo="pzA">自動</button></div>' +
    '<div><span class="lab">水位制御</span><button data-bact="lv-m" data-bo="lvM">手動</button><button data-bact="lv-a" data-bo="lvA">自動</button></div></div></div>' +
    '<div class="ma-bank"><div class="ma" data-ma="v9ht"></div><div class="ma" data-ma="v9sp"></div><div class="ma" data-ma="v9ch"></div></div></div></div>';
  pri += '<div class="panel fix">' + ttl('炉心', '31-17') + strip('31-18', '中性子出力', 'nP', 0, 120, '%', rzH(89)) + strip('31-19', '燃料 平均温度', 'tF', 0, 2000, '℃', rzH(88)) +
    strip('31-20', '崩壊熱', 'dH', 0, 220, 'MW') + '</div>';
  pri += '<div class="panel fix">' + ttl('余熱除去', '34-10') + strip('34-02', '冷却材 平均', 'tCool2', 0, 340, '℃') +
    '<div class="pps-cells">' + cell('余熱除去 ポンプ', 'rhr-on', '入', 'rhrOn', 'rhr-off', '切', 'rhrOff', null, null, 1) + '</div></div>' + ann('31-53', [['1 次 圧力 高', 'anZ1'], ['1 次 圧力 低', 'anZ2'], ['加圧器 水位 高', 'anZ3'], ['加圧器 水位 低', 'anZ4'], ['ヒータ 全出力', 'anZ5'], ['スプレイ 作動', 'anZ6'], ['圧力制御 手動', 'anZ7'], ['水位制御 手動', 'anZ8']]) + '</div>';
  pri += '</div></div>';

  /* ---- SG・給水 ---- */
  var sg = '<div class="c8v"><div class="vgrid g3p">';
  sg += '<div class="col"><div class="panel fix">' + ttl('蒸気発生器 ПГВ-1000МКП (横置き)', '36-01') + '<div class="lp4"><span></span>';
  for (i = 1; i <= 4; i++) sg += '<span class="lh">ПГ-' + i + '</span>';
  [['L', 'm', '水位'], ['Q', 'MW', '伝熱'], ['V', '%', '給水弁']].forEach(function (r) {
    sg += '<span class="lab">' + r[2] + '</span>';
    for (var j = 0; j < 4; j++) sg += '<span class="dig"><span data-bv="s' + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
  });
  sg += '</div>';
  for (i = 0; i < 4; i++) sg += strip('36-1' + (i + 1), 'ПГ-' + (i + 1) + ' 水位', 'sgL' + i, -1.5, 1.5, 'm', rzL(23) + rzH(67));
  sg += '<div class="marow4">';
  for (i = 0; i < 4; i++) sg += '<div class="ma" data-ma="v9fv' + i + '"></div>';
  sg += '</div></div>';
  sg += '<div class="panel grow">' + ttl('大気放出弁 БРУ-А', '42-31');
  for (i = 0; i < 4; i++) sg += strip('42-3' + (i + 2), 'ПГ-' + (i + 1) + ' БРУ-А', 'ba' + i, 0, 100, '%');
  sg += '<div class="marow4">';
  for (i = 0; i < 4; i++) sg += '<div class="ma" data-ma="v9ba' + i + '"></div>';
  sg += '</div></div></div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('脱気器', '38-01') + strip('38-02', '水位', 'daL', 0, 3.2, 'm', rzL(16) + rzH(90)) + strip('38-03', '圧力', 'daP', 0, 1, 'MPa', rzL(20)) +
    strip('38-04', '水位調整弁', 'daLv', 0, 100, '%') + '</div>';
  sg += '<div class="panel fix">' + ttl('主給水 ТПН', '37-10', nrun('fpN')) +
    strip('37-05', '給水 流量', 'fwF', 0, 7000, 't/h') + strip('37-06', '給水弁 平均', 'fwV', 0, 100, '%') + strip('37-02', '給水 温度', 'fwTemp', 0, 250, '℃') +
    '<div class="spd-wrap" style="align-items:center;margin-top:4px"><div class="spd-left"><div class="pps-cells winb">' + cell('給水ポンプ', 'fp-up', '起動', 'fpUpO', 'fp-dn', '停止', 'fpDnO', 'fwT', 't/h', 1) +
    cell('給水制御', 'fw-man', '手動', 'fwM', 'fw-auto', '自動', 'fwA') + cell('補助給水', 'aux-on', '入', 'auxOn', 'aux-off', '切', 'auxOff', null, null, 1) +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="v9fw"></div></div></div></div>';
  sg += '<div class="panel fix">' + ttl('主蒸気', '41-01') + strip('41-02', '主蒸気 圧力', 'stP', 0, 9, 'MPa', rzH(81)) + strip('41-03', '主蒸気 温度', 'stT', 0, 300, '℃') +
    strip('41-04', '主蒸気 流量', 'stF', 0, 7000, 't/h') + '</div>';
  sg += '<div class="panel grow">' + ttl('主蒸気隔離弁 БЗОК', '41-11') + '<div class="pps-cells winb c4">';
  for (i = 0; i < 4; i++) sg += vcell('ПГ-' + (i + 1), 'ms-open-' + i, 'msO' + i, 'ms-close-' + i, 'msC' + i);
  sg += '</div></div></div>';
  sg += '<div class="col">' + ann('37-21', [['SG 水位 高', 'anF1'], ['SG 水位 低', 'anF2'], ['主蒸気 圧力 高', 'anF3'], ['主蒸気 圧力 低', 'anF4'], ['БРУ-К 開', 'anF5'], ['БРУ-А 開', 'anF6'], ['MSIV 閉', 'anF7'], ['補助給水 運転', 'anF8'], ['給水ポンプ 停止', 'anF9'], ['給水制御 手動', 'anFA'], ['SG 水位 低低', 'anFB'], ['主蒸気 圧力 低低', 'anFC']]) +
    '</div>';
  sg += '</div></div>';

  /* ---- タービン・復水器 ---- */
  var HWCP = '<div class="panel fix">' + ttl('ホットウェル・復水ポンプ', '56-01', '<span class="dig" style="margin-left:auto;width:92px;height:20px"><span data-bv="cpF">0</span><span class="unit">t/h</span></span>') + strip('56-02', 'ホットウェル', 'hwL', -400, 400, 'mm', rzL(15) + rzH(85)) + '<div class="pps-cells winb c3">';
  for (i = 1; i <= 3; i++) HWCP += cell('CP-' + i, 'cp-start-' + i, '起動', 'cp' + i + 'On', 'cp-stop-' + i, '停止', 'cp' + i + 'Off', null, null, 1);
  HWCP += '</div></div>';
  var POL = '<div class="panel grow">' + ttl('復水脱塩・純水', '56-11') + strip('56-12', '復水貯蔵 CST', 'cst', 0, 100, '%', rzL(20)) + strip('56-13', '純水タンク', 'dwTank', 0, 100, '%', rzL(20)) +
    strip('56-14', '復水 導電率', 'secCond', 0, 2, 'µS', rzH(25)) + '<div class="pps-cells winb">' +
    cell('脱塩器 A', 'pol-0-use', '使用', 'pol0u', 'pol-0-regen', '再生', 'pol0r', 'pol0', '%') + cell('脱塩器 B', 'pol-1-use', '使用', 'pol1u', 'pol-1-regen', '再生', 'pol1r', 'pol1', '%') +
    '<div><span class="lab">純水製造</span><button data-bact="dw-start" data-lens="gn" data-bo="dwOn">起動</button><button data-bact="dw-stop" data-lens="rd" data-bo="dwOff">停止</button><button data-bact="dw-regen" data-bo="dwRg">再生</button></div>' +
    '</div></div>';
  var tb = '<div class="c8v"><div class="vgrid g3c">';
  tb += '<div class="col"><div class="panel fix">' + ttl('タービン補機', '52-01') + '<div class="pps-cells winb">' +
    cell('潤滑油', 'lube-start', '起動', 'lubeOn', 'lube-stop', '停止', 'lubeOff', 'lubeP', 'MPa', 1) +
    cell('制御油', 'ehc-start', '起動', 'ehcOn', 'ehc-stop', '停止', 'ehcOff', 'ehcP', 'MPa', 1) +
    cell('ドレン', 'tdrain-open', '開', 'drnO', 'tdrain-close', '閉', 'drnC') +
    cell('補助蒸気', 'auxst-open', '開', 'auxO', 'auxst-close', '閉', 'auxC') +
    cell('グランド蒸気', 'gland-start', '起動', 'glOn', 'gland-stop', '停止', 'glOff', 'glP', 'MPa', 1) +
    cell('ターニング', 'tgear-on', '入', 'tgOn', 'tgear-off', '切', 'tgOff', 'tgRpm', 'rpm') + '</div></div>';
  tb += '<div class="panel fix">' + ttl('振動・伸び差', '52-21') +
    strip('52-22', '振動', 'vib', 0, 10, 'mm/s', rzH(71)) + strip('52-23', '伸び差', 'dexp', -4, 4, 'mm', rzL(13) + rzH(87)) +
    '<div class="fz">' + kv('軸受温度', 'brgT', '℃') + kv('車室温度', 'metT', '℃') + '</div></div>' + HWCP + POL + '</div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('昇速・負荷制御 (3000 rpm)', '53-01') +
    '<div class="kv4"><span class="lab">回転数</span><span class="dig big"><span data-bv="rpm">0</span><span class="unit">rpm</span></span><span class="lab">速度基準</span><span class="dig w104"><span data-bv="rpmRef">0</span><span class="unit">rpm</span></span></div>' +
    '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells">' +
    '<div><span class="lab">速度目標</span><span class="brow b3"><button data-bact="spd-0" data-bo="s0">0</button><button data-bact="spd-1500" data-bo="s1500">1500</button><button data-bact="spd-3000" data-bo="s3000">3000</button></span></div>' +
    '<div><span class="lab">昇速率</span><span class="brow b3"><button data-bact="acc-2" data-bo="a1">遅</button><button data-bact="acc-5" data-bo="a3">中</button><button data-bact="acc-10" data-bo="a6">速</button></span></div>' +
    '<div><span class="lab">АРМ モード</span><span class="brow b2"><button data-bact="arm-n" data-bo="armN">N</button><button data-bact="arm-t" data-bo="armT">T</button></span></div>' +
    '<div><span class="lab">タービン</span><span class="brow b2"><button data-bact="tg-trip" data-lens="rd" data-bo="tgTr">TG トリップ</button><button data-bact="tg-reset">TG 復帰</button></span></div>' +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="v9ld"></div><div class="ma" data-ma="v9lr"></div></div></div></div>';
  tb += '<div class="panel grow">' + ttl('発電機', '54-01') + '<div class="gdials"><div><svg viewBox="0 0 100 100" id="c8dHz"></svg><span class="lab">周波数</span></div>' +
    '<div><svg viewBox="0 0 100 100" id="c8dKv"></svg><span class="lab">電圧</span></div><div><svg viewBox="0 0 100 100" id="c8dMW"></svg><span class="lab">電力</span></div></div>' +
    '<div class="genlow"><div class="syncwrap"><svg viewBox="0 0 100 100" id="c8sync"></svg><div class="lab" style="text-align:center">同期検定器</div></div><div class="gsw"><div class="kvc">' +
    '<div class="kv"><span class="lab">系統</span><span class="dig w104"><span data-bv="grid">50.00</span><span class="unit">Hz</span></span></div>' +
    '<div class="kv"><span class="lab">調速弁</span><span class="dig w104"><span data-bv="gvP">0</span><span class="unit">%</span></span></div></div>' +
    '<div class="gsw-row"><div class="pps-cells"><div><span class="lab">励磁 AVR</span><button data-bact="avr-on" data-bo="avrOn">入</button><button data-bact="avr-off" data-bo="avrOff">切</button></div>' +
    '<div><span class="lab">遮断器</span><span class="brow b2"><button data-bact="brk-open" data-bo="brkOff">開放</button><button data-bact="brk-close" data-bo="brkOn">投入</button></span></div></div></div></div></div></div>' + ann('54-21', [['遮断器 開', 'anG1'], ['AVR 切', 'anG2'], ['TG トリップ', 'anG3'], ['軸振動 高', 'anG4'], ['軸受 温度 高', 'anG5'], ['潤滑油 圧力 低', 'anG6'], ['復水器 真空 低', 'anG7'], ['ターニング 中', 'anG8']]) + '</div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('復水器', '55-01') + strip('55-02', '復水器真空', 'vac', 0, 100, 'kPa', rzL(85)) + '<div class="pps-cells winb">';
  for (i = 1; i <= 4; i++) tb += cell('循環水 ' + i, 'cw-start-' + i, '起動', 'cw' + i + 'On', 'cw-stop-' + i, '停止', 'cw' + i + 'Off', 'cw' + i + 'f', 'km³/h', 1);
  tb += cell('空気抽出器', 'vp-start', '起動', 'vpOn', 'vp-stop', '停止', 'vpOff', null, null, 1) + vcell('真空破壊弁', 'vb-open', 'vbO', 'vb-close', 'vbC') +
    cell('補給 1', 'mu-start-1', '起動', 'mu1On', 'mu-stop-1', '停止', 'mu1Off', null, null, 1) + cell('補給 2', 'mu-start-2', '起動', 'mu2On', 'mu-stop-2', '停止', 'mu2Off', null, null, 1) + '</div></div>';
  tb += '<div class="panel fix">' + ttl('復水器 蒸気放出 БРУ-К', '42-11') + strip('42-12', '主蒸気 圧力', 'stP', 0, 9, 'MPa', rzH(81)) + strip('42-13', 'БРУ-К 流量', 'bkF', 0, 4000, 't/h') +
    '<div class="ma-bank" style="margin-top:4px"><div class="ma" data-ma="v9bk"></div></div></div>';
  tb += '</div>';
  tb += '</div></div>';

  /* ---- 保護 АЗ・ПЗ ---- */
  var SD1 = [['中性子束高', '107 %', 'a0'], ['原子炉ペリオド短 (出力10%未満)', '10 s', 'a1'], ['1次冷却材圧力高', '17.7 MPa', 'a2'], ['1次冷却材圧力低 (出力75%超)', '14.7 MPa', 'a3'], ['1次冷却材圧力低低', '13.7 MPa', 'a4'],
    ['加圧器水位低', '20 %', 'a5'], ['炉心出口サブクール度低', '5 ℃', 'a6'], ['1次冷却材ポンプ2台以上停止', '2 台', 'a7'], ['蒸気発生器水位低', '−0.8 m', 'a8'], ['主蒸気圧力低', '5.0 MPa', 'a9'], ['主蒸気圧力高', '8.0 MPa', 'aA']];
  var SD2 = [['ПЗ-1 中性子束高', '104 %', 'b0'], ['ПЗ-1 1次冷却材圧力高', '17.2 MPa', 'b1'], ['ПЗ-1 主蒸気圧力高', '7.6 MPa', 'b2'], ['ПЗ-2 中性子束高', '102 %', 'b3']];
  function aztbl(rows) {
    var h = '<div class="azt"><span class="lh">信号</span><span class="lh">設定値</span><span class="lh">現在値</span><span class="lh">動作</span>';
    rows.forEach(function (r) { h += '<span class="lab">' + r[0] + '</span><span class="lab sv">' + r[1] + '</span><span class="dig"><span data-bv="' + r[2] + '">0</span></span>' + ind('動作', r[2] + 'L', 'rd'); });
    return h + '</div>';
  }
  var saf = '<div class="c8v"><div class="vgrid g3c">';
  saf += '<div class="col"><div class="panel fix">' + ttl('緊急停止 АЗ 信号', '63-11') + aztbl(SD1) +
    '<div class="pps-cells"><div><span class="lab">АЗ</span><span class="grow">' + ind('作動', 'azOn', 'rd') + ind('待機', 'azRdy', 'gn') + '</span></div>' +
    '<div><span class="lab">АЗ 復帰</span><span class="brow b2"><button data-bact="az-rst">復帰</button></span></div></div>' +
    '<div class="fz">' + kv('原因', 'azWhy', '') + '</div></div>' + ann('63-12', [['АЗ 作動', 'anA1'], ['ПЗ-1', 'anA2'], ['ПЗ-2', 'anA3'], ['УПЗ', 'anA4'], ['高圧注入', 'anA5'], ['SG 隔離', 'anA6'], ['1 次 圧力 低低', 'anA7'], ['主蒸気 圧力 高', 'anA8']]) + '</div>';
  saf += '<div class="col"><div class="panel fix">' + ttl('予防保護 ПЗ 信号', '63-21') + aztbl(SD2) +
    '<div class="pps-cells"><div><span class="lab">ПЗ</span><span class="grow">' + ind('ПЗ-1', 'pz1On', 'rd') + ind('ПЗ-2', 'pz2On') + '</span></div></div></div>';
  saf += '<div class="panel fix">' + ttl('急速出力降下 УПЗ', '63-22') + strip('63-23', '第 10 群', 'g9', 0, 100, '%') +
    '<div class="pps-cells"><div><span class="lab">УПЗ</span><span class="grow">' + ind('作動', 'upzOn', 'rd') + ind('待機', 'upzRdy', 'gn') + '</span></div>' +
    '<div><span class="lab">УПЗ 手動</span><span class="brow b2"><button data-bact="upz">УПЗ</button></span></div>' +
    '<div><span class="lab">УПЗ 復帰</span><span class="brow b2"><button data-bact="upz-rst">復帰</button></span></div></div></div>';
  saf += '<div class="panel fix">' + ttl('蓄圧注入 ГЕ・高圧注入', '63-31');
  for (i = 0; i < 4; i++) saf += strip('63-3' + (i + 2), 'ГЕ-' + (i + 1) + ' 水量', 'ge' + i, 0, 100, '%', rzL(10));
  saf += '<div class="pps-cells">' + cell('ГЕ 隔離', 'ge-iso', '隔離', 'geI', 'ge-norm', '待機', 'geN') +
    '<div data-u="4"><span class="lab">高圧注入</span><span class="grow">' + ind('注入中', 'hpiOn', 'rd') + '</span></div></div></div>' +
    '</div>';
  saf += '<div class="col"><div class="panel fix">' + ttl('1 次系 状態', '62-31') + strip('62-32', '中性子出力', 'nP', 0, 120, '%', rzH(89)) + strip('62-33', '1 次 流量', 'flow', 0, 120, '%', rzL(25)) +
    strip('62-34', '1 次 圧力', 'p1', 12, 18, 'MPa', rzL(45) + rzH(95)) + strip('62-35', 'サブクール', 'sub', 0, 50, '℃', rzL(10)) + strip('62-36', 'ПГ 水位 最低', 'sgMin', -1.5, 1.5, 'm', rzL(23)) + '</div>' +
    '</div>';
  saf += '</div></div>';

  /* ---- 記録・保守 ---- */
  var PENS = [['中性子出力', '%', 0, 120, '#b8321f', 'nP'], ['炉出口', '℃', 260, 340, '#27407e', 'tOut'], ['炉入口', '℃', 260, 340, '#4f7fc4', 'tIn'], ['1 次 流量', '%', 0, 120, '#2d7a36', 'flow'],
    ['1 次 圧力', 'MPa', 12, 18, '#8a5a14', 'p1'], ['加圧器 水位', '%', 0, 100, '#6a3d8f', 'pzL'], ['主蒸気 圧力', 'MPa', 0, 9, '#1f7a75', 'stP'], ['給水 流量', 't/h', 0, 7000, '#a0662b', 'fw'],
    ['電気出力', 'MW', 0, 1300, '#c0398a', 'mw'], ['回転数', 'rpm', 0, 3300, '#555a5e', 'rpm'], ['第 10 群', '%', 0, 100, '#3b6e2a', 'g9'], ['Xe', '比', 0, 2.5, '#9a7d16', 'xe'],
    ['中性子出力 (lg)', 'lg', -8, 1, '#2d7a36', 'lgN'], ['対数率', '%/s', -2, 2, '#c0398a', 'lr'], ['SG 水位 平均', 'm', -1.5, 1.5, '#b8321f', 'sgL'], ['脱気器 水位', 'm', 0, 3.2, '#1f7a75', 'daL'], ['復水器真空', 'kPa', 0, 100, '#9a7d16', 'vac'], ['振動', 'mm/s', 0, 10, '#8a5a14', 'vib'], ['崩壊熱', 'MW', 0, 220, '#555a5e', 'dH'], ['サブクール', '℃', 0, 50, '#27407e', 'sub']];
  var penOn; try { penOn = JSON.parse(localStorage.getItem('pps-v9-pens')); } catch (e) { penOn = null; }
  if (!Array.isArray(penOn) || penOn.length !== PENS.length) penOn = PENS.map(function (p, j) { return [0, 4, 6, 8].indexOf(j) >= 0; });
  var recH = '<div class="c8v"><div class="vgrid g2r">';
  recH += '<div class="col"><div class="panel grow">' + ttl('記録計', '42-21') + '<div class="pensel">' +
    PENS.map(function (p, j) { return '<label class="lab"><input type="checkbox" data-pen="' + j + '"' + (penOn[j] ? ' checked' : '') + '><i style="background:' + p[4] + '"></i>' + p[0] + '</label>'; }).join('') +
    '</div><div class="tbox"><canvas id="c8trR"></canvas></div></div></div>';
  recH += '<div class="col"><div class="panel evp">' + ttl('事象記録', '14-11') + '<div class="evlog" id="c8ev"></div></div>' +
    PPFix.html(ttl, '6号機 VVER-1200') +
    '<div class="panel fix">' + ttl('保存・読込', '14-21') + '<div class="pps-cells">';
  for (i = 1; i <= 3; i++) recH += '<div><span class="lab">枠 ' + i + '</span><span class="brow b2"><button data-bact="slot-save-' + i + '">保存</button><button data-bact="slot-load-' + i + '">読込</button></span><span class="lab slotinfo" data-slot="' + i + '">空</span></div>';
  recH += '</div></div></div></div></div>';

  /* ---- 欄の割り付け(列ごとに上から。js/pack.js) ---- */
  var LAYOUT = {
    nis: [['13-31', '13-34', '13-41', ['13-82']], ['13-51', '13-61', '13-81'], ['13-71', '13-10', '13-91']],
    pri: [['33-10', '31-10', '31-11'], ['36-01', '42-31'], ['37-10', '38-01', '31-61', '31-17']],
    tb: [['52-01', '52-21', '56-01', '56-11'], ['53-01', '54-01', '54-21'], ['55-01', '42-11', '41-01', '41-11']],
    saf: [['63-11', '62-31'], ['63-21', '63-22', '34-10', '63-12'], ['63-31', '31-52', '31-53', '37-21']]
  };
  var packed = window.PPSPack('c8v', { nis: nis, pri: pri, sg: sg, tb: tb, saf: saf }, LAYOUT);
  Object.keys(packed).forEach(function (v) { $(v + 'Tab').innerHTML = packed[v]; });
  $('recTab').innerHTML = recH;
  ['priTab', 'tbTab', 'nisTab', 'safTab', 'recTab'].forEach(function (id) { $(id).style.padding = '0'; });
  if (window.PPSMA && PPSMA.scan) PPSMA.scan(document);
  if (window.PPDial) {
    PPDial.fill('c8dHz', { min: 45, max: 55, major: 2, minor: 4, unit: 'Hz', digits: 0 });
    PPDial.fill('c8dKv', { min: 0, max: 30, major: 5, minor: 5, unit: 'kV', digits: 0 });
    PPDial.fill('c8dMW', { min: 0, max: 1400, major: 200, minor: 4, unit: 'MW', digits: 0 });
    PPDial.syncFill('c8sync', 'c8syncN');
  }

  /* ---------------- 操作 ---------------- */
  var msg = '';
  function act(a) {
    var sim = S(), m, g = sim.getState();
    if (a === 'hold-rel') { sim.holdRelease(); return true; }
    var fx = PPFix.act(sim, a); if (fx !== null) return fx;
    if ((m = /^vb-(open|close)$/.exec(a))) return sim.valveCmd('vb', m[1] === 'open') || true;   // 真空破壊弁は配管操作の弁と同じ 1 つ
    var r = fc.act(a); if (r !== null && r !== undefined) return r;
    if ((m = /^gcn-(start|stop)-(\d)$/.exec(a))) { m[1] === 'start' ? sim.pumpStart(+m[2]) : sim.pumpStop(+m[2]); return true; }
    if (a === 'g10-in') { sim.rodMove(9, -1); return true; } if (a === 'g10-out') { sim.rodMove(9, 1); return true; }
    if (a === 'g10-stop') { sim.rodMove(9, 0); return true; } if (a === 'seq-stop') { sim.rodSeq(0); return true; }
    if (a === 'seq-in') { sim.rodSeq(-1); return true; } if (a === 'seq-out') { sim.rodSeq(1); return true; }
    if (a === 'arm-on') { sim.setArm(true); return true; } if (a === 'arm-off') { sim.setArm(false); return true; }
    if (a === 'arm-n') { sim.setArmMode('N'); return true; } if (a === 'arm-t') { sim.setArmMode('T'); return true; }
    if (a === 'mk-dil') { sim.setMakeup('dilute', sim.__mkr || 0.0003); return true; } if (a === 'mk-bor') { sim.setMakeup('borate', sim.__mkr || 0.0003); return true; }
    if (a === 'mk-off') { sim.setMakeup('off'); return true; }
    if ((m = /^mkr-(\d)$/.exec(a))) { var rt = [0, 0.0001, 0.0003, 0.001][+m[1]]; sim.__mkr = rt; if (sim.makeup !== 'off') sim.setMakeup(sim.makeup, rt); return true; }
    if (a === 'pz-a') { sim.setPzrAuto(true); return true; } if (a === 'pz-m') { sim.setPzrAuto(false); return true; }
    if (a === 'lv-a') { sim.setPzrLvlAuto(true); return true; } if (a === 'lv-m') { sim.setPzrLvlAuto(false); return true; }
    if (a === 'rhr-on') { sim.setRhr(true); return true; } if (a === 'rhr-off') { sim.setRhr(false); return true; }
    if (a === 'aux-on') { sim.setAuxFeed(true); return true; } if (a === 'aux-off') { sim.setAuxFeed(false); return true; }
    if ((m = /^ms-(open|close)-(\d)$/.exec(a))) { sim.setMsiv(+m[2], m[1] === 'open'); return true; }
    if (a === 'ge-iso') { sim.setGeIso(true); return true; } if (a === 'ge-norm') { sim.setGeIso(false); return true; }
    if (a === 'az-rst') { sim.resetAZ(); return true; } if (a === 'upz') { sim.doUPZ('手動'); return true; } if (a === 'upz-rst') { sim.resetUPZ(); return true; }
    if (a === 'fp-up') { sim.setFeedPumps(sim.feedPumps + 1); return true; } if (a === 'fp-dn') { sim.setFeedPumps(sim.feedPumps - 1); return true; }
    if (a === 'fw-auto') { sim.setFeedAuto(true); return true; } if (a === 'fw-man') { sim.setFeedAuto(false); return true; }
    if ((m = /^spd-(\d+)$/.exec(a))) { sim.setSpeedTarget(+m[1]); return true; }
    if ((m = /^acc-(\d+)$/.exec(a))) { sim.setAccel(+m[1]); return true; }
    if (a === 'lube-start') { M.lube.run = true; return true; } if (a === 'lube-stop') { if (g.rpm > 10 || M.tgRpm > 0.5) return '回転中は止められない'; M.lube.run = false; return true; }
    if (a === 'ehc-start') { M.ehc.run = true; return true; } if (a === 'ehc-stop') { M.ehc.run = false; return true; }
    if (a === 'tdrain-open') { M.drainOpen = true; return true; } if (a === 'tdrain-close') { M.drainOpen = false; return true; }
    if (a === 'auxst-open') { M.auxSt = true; return true; } if (a === 'auxst-close') { M.auxSt = false; return true; }
    if (a === 'gland-start') { if (!M.auxSt) return '補助蒸気が閉じている'; M.gland.run = true; return true; } if (a === 'gland-stop') { M.gland.run = false; return true; }
    if (a === 'tgear-on') { if (!M.lube.run) return '潤滑油ポンプが止まっている'; M.tgear = true; return true; } if (a === 'tgear-off') { M.tgear = false; return true; }
    if (a === 'tg-trip') { sim.tgTrip('手動'); return true; } if (a === 'tg-reset') { sim.tgReset(); return true; }
    if (a === 'avr-on') { M.avr = true; return true; } if (a === 'avr-off') { if (g.brk) return '並列中は切れない'; M.avr = false; return true; }
    if (a === 'brk-open') { sim.breaker(false); return true; } if (a === 'brk-close') { feedEngine(sim); if (!M.avr) return '励磁が入っていない'; sim.breaker(true); return true; }
    if ((m = /^slot-(save|load)-(\d)$/.exec(a))) { slot(m[1], +m[2]); return true; }
    return null;
  }
  var SLOTKEY = 'pps_vver1200_slot_';
  function slot(op, n) {
    var s = S();
    if (op === 'save') {
      var o = {}; Object.keys(s).forEach(function (k) { var v = s[k]; if (typeof v !== 'function' && k !== 'ic' && k !== 'def' && k !== '__ma' && k !== '__mkr') o[k] = v; });
      var g = s.getState(); localStorage.setItem(SLOTKEY + n, JSON.stringify({ label: new Date().toLocaleString('ja-JP') + ' 出力 ' + (g.powerFrac * 100).toFixed(1) + '%', st: o, aux: { M: M, fc: fc.serialize() } }));
    } else {
      var d = null; try { d = JSON.parse(localStorage.getItem(SLOTKEY + n) || 'null'); } catch (e) { d = null; }
      if (!d && localStorage.getItem(SLOTKEY + n) == null) return;
      if (!d || !PPBopCommon.checkSave(d.st, JSON.stringify(s)) || (d.aux && !PPBopCommon.checkSave(d.aux.M, JSON.stringify(M)))) {   // 壊れた保存は読まず、盤の状態を変えない
        [].forEach.call(document.querySelectorAll('.slotinfo'), function (el) { if (+el.dataset.slot === +n) el.textContent = '読込不可 (壊れた保存)'; });
        return;
      }
      Object.keys(d.st).forEach(function (k) { s[k] = d.st[k]; });
      if (d.aux) { Object.assign(M, d.aux.M); fc.restore(d.aux.fc); }   // 補機 (この盤の状態)。前の版の保存には入っていない
      hist.length = 0;
    }
    slotInfo();
  }
  function slotInfo() {
    [].forEach.call(document.querySelectorAll('.c8v .slotinfo'), function (el) {
      var d = null; try { d = JSON.parse(localStorage.getItem(SLOTKEY + el.dataset.slot) || 'null'); } catch (e) { d = null; }
      el.textContent = d ? d.label : '空';
    });
  }
  slotInfo();
  document.addEventListener('change', function (e) {
    var c = e.target; if (!c.dataset || c.dataset.pen == null || !c.closest('.c8v')) return;
    penOn[+c.dataset.pen] = c.checked; try { localStorage.setItem('pps-v9-pens', JSON.stringify(penOn)); } catch (x) {}
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.c8v [data-bact]'); if (!b) return;
    var r = act(b.dataset.bact); if (typeof r === 'string') msg = r;
    render();
  });

  /* ---------------- 記録計 (4号機と同じ多軸目盛) ---------------- */
  var SPAN = 600, hist = []; (window.PPRecs=window.PPRecs||{}).aux=function(){return hist};   // マルチで記録を全員でそろえる(js/multiplayer.js の recTick)
  function tlab(v, d) { var a = Math.abs(v); var t = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(d || 0); return (v < 0 ? '−' : '') + t; }
  function drawTrend(cv, series) {
    if (window.PPMimic && PPMimic.trend && !document.body.classList.contains("sim-mobile")) return PPMimic.trend(cv, hist, series, SPAN);
    if (!cv) return; var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var c = cv.getContext('2d'); c.clearRect(0, 0, W, H);
    var FONT = "'Power Panel Meiban','Power Panel Maru',sans-serif", fs = 10 * k; c.font = fs + 'px ' + FONT;
    var fr = ch >= 145 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
    series.forEach(function (q) { var w = c.measureText(q.unit).width; fr.forEach(function (f) { w = Math.max(w, c.measureText(tlab(q.lo + (q.hi - q.lo) * f, q.dec)).width); }); q.w = w + 6 * k; });
    var top = 14 * k, bot = 14 * k, x0 = 4 * k, x1 = W - 9 * k; series.forEach(function (q) { x0 += q.w; });
    var y0 = top, y1 = H - bot;
    c.fillStyle = '#f1ecd9'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (var i = 0; i <= 10; i++) { var y = Math.round(y1 - (y1 - y0) * i / 10) + 0.5; c.strokeStyle = i % 5 ? '#d3c8aa' : '#a8997a'; c.lineWidth = i % 5 ? 0.8 : 1.5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); }
    c.textAlign = 'center'; c.fillStyle = '#2a2b27';
    for (var m = 0; m <= SPAN / 60; m++) { var x = Math.round(x1 - (x1 - x0) * m * 60 / SPAN) + 0.5, mj = m % 5 === 0; c.strokeStyle = mj ? '#a8997a' : '#dcd2b6'; c.lineWidth = mj ? 1.5 : 0.8; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); if (mj) c.fillText(m ? '−' + m : '0', x, H - 3 * k); }
    c.textAlign = 'left'; c.fillText('分', 4 * k, H - 3 * k); c.strokeStyle = '#5d574a'; c.lineWidth = k; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    var xs = 4 * k;
    series.forEach(function (q) {
      var xr = xs + q.w - 3 * k; c.fillStyle = q.color; c.textAlign = 'right';
      c.font = 'bold ' + fs + 'px ' + FONT; c.fillText(q.unit, xr, top - 4 * k); c.font = fs + 'px ' + FONT;
      fr.forEach(function (f) { var yy = y1 - (y1 - y0) * f; c.textBaseline = f === 1 ? 'top' : (f === 0 ? 'alphabetic' : 'middle'); c.fillText(tlab(q.lo + (q.hi - q.lo) * f, q.dec), xr, f === 1 ? yy + k : (f === 0 ? yy - k : yy)); });
      c.textBaseline = 'alphabetic'; c.fillRect(xs, top - 2 * k, q.w - 4 * k, 1.4 * k); xs += q.w;
    });
    if (!hist.length) return;
    var t1 = hist[hist.length - 1].t, t0 = t1 - SPAN;
    c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
    series.forEach(function (q) {
      c.strokeStyle = q.color; c.lineWidth = 1.4 * k; c.beginPath(); var on = false;
      hist.forEach(function (p) { if (p.t < t0) return; var v = q.get(p), xx = x1 - (t1 - p.t) / SPAN * (x1 - x0), yy = y1 - clamp((v - q.lo) / (q.hi - q.lo), -0.02, 1.02) * (y1 - y0); if (!on) { c.moveTo(xx, yy); on = true; } else c.lineTo(xx, yy); });
      c.stroke();
    });
    c.restore();
    series.forEach(function (q) { var yy = y1 - clamp((q.get(hist[hist.length - 1]) - q.lo) / (q.hi - q.lo), 0, 1) * (y1 - y0); c.fillStyle = q.color; c.beginPath(); c.moveTo(x1 + 0.5 * k, yy); c.lineTo(x1 + 7 * k, yy - 4 * k); c.lineTo(x1 + 7 * k, yy + 4 * k); c.closePath(); c.fill(); });
  }
  function P(lo, hi, unit, color, f, dec) { return { lo: lo, hi: hi, unit: unit, color: color, get: f, dec: dec || 0 }; }
  function G(k) { return function (p) { return p[k]; }; }
  function P(lo, hi, unit, color, f, dec) { return { lo: lo, hi: hi, unit: unit, color: color, get: f, dec: dec || 0 }; }
  function G(k) { return function (p) { return p[k]; }; }
  var TR = {
    c8trN: [P(-8, 1, 'lg', '#b8321f', G('lgN')), P(0, 120, '%', '#27407e', G('nP')), P(0, 2.5, '比', '#2d7a36', G('xe'), 1), P(0, 100, '%', '#8a5a14', G('g9'))],
  };

  /* ---------------- 表示 ---------------- */
  function vis(id) { return PPBoard4.seen(id); }   // 1 つのタブに、いくつかの画面の欄が並ぶことがある(js/board4.js)
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function render() {
    var drF = window.PPDrive ? PPDrive.fr(M) : {};   // 補機の回転・開きの割合(js/drive.js)
    var sim = S(); if (!sim) return; var g = sim.getState(), f = fc.state;
    var tab = ['nisTab', 'priTab', 'tbTab', 'safTab', 'recTab'].some(vis); if (!tab) { var mt = performance.now(); if (!vis('mainTab') || mt - (render.t || -1e9) < 500) return; render.t = mt; } if (!$('views')) return;   // 主操作盤に入れた警報窓の分
    var root = $('views');
    var n = Math.max(g.powerFrac, 1e-12), lgS = clamp(Math.log10(n * 1e11), 0, 6), lgI = clamp(Math.log10(n), -7, 1), rp = g.rhoPcm;
    var per = g.period > 0 && g.period < 9999 ? g.period : null, dH = g.decayFrac * MWT, qT = sum(g.qSg);
    var sgAvg = sum(g.sgLevel) / 4, sgMin = Math.min.apply(null, g.sgLevel), fvA = sum(g.feedValve) / 4 * 100, g10 = g.rod[9];
    var npc = g.powerFrac * 100, rodC = 1 - 0.06 * (1 - g10);   // ДПЗ: 中心ほど高い径方向分布 (推定)
    var NUM = {
      su1: lgS, su2: clamp(lgS - 0.03, 0, 6), icD: lgI, icE: clamp(lgI + 0.02, -7, 1), icF: clamp(lgI - 0.02, -7, 1),
      zp0: npc * 1.18 * rodC, zp1: npc * 1.06, zp2: npc * 0.92, zp3: npc * 0.71,
      rRod: rp.rods, rB: rp.boron, rXe: rp.xe, rFu: rp.fuel, rMo: rp.mod, rTot: rp.total, bor: g.boron, pSet: g.powerSet * 100,
      flow: g.flowFrac * 100, tIn: g.tIn, tOut: g.tOut, tCool: g.tCool, tCool2: g.tCool, sub: g.subcool, p1: g.p1, pzL: g.pzrLevel * 100, pzH: g.pzrHeater * 100, pzS: g.pzrSpray * 100, chg: g.charging * 100,
      nP: npc, tF: g.tFuel, dH: dH, g9: g10 * 100,
      stP: g.steamP, stT: g.steamT, stF: g.steamFlow * 3.6, daL: f.da.level, daP: f.da.press, daLv: f.da.lvValve * 100, fwF: g.feedFlow * 3.6, fwV: fvA, fwTemp: g.feedT,
      bkF: g.bruK * 0.6 * RATED_TPH * Math.max(g.steamP, 0) / 7.0,
      vib: M.vib, dexp: M.dexp, brgT: M.brgT, metT: M.metT, vac: g.vacuum, hwL: f.hw.level, cst: (f.cst[0] + f.cst[1]) * 50, dwTank: f.dw.tank * 100, secCond: f.secCond, sgMin: sgMin
    };
    for (var j = 0; j < 12; j++) NUM['g' + j] = g.rod[j] * 100;
    for (j = 0; j < 4; j++) { NUM['sgL' + j] = g.sgLevel[j]; NUM['ba' + j] = g.bruA[j] * 100; NUM['ge' + j] = g.ge[j] * 100; }
    var V = {};
    Object.keys(NUM).forEach(function (k) { V[k] = fmt(NUM[k], /^(su|ic)/.test(k) ? 1 : /^(p1|stP|daP|daL$|sgL|sgMin|secCond|bor)/.test(k) ? 2 : /^(zp|nP|sub|g\d)/.test(k) ? 1 : 0); });
    V.dexp = (M.dexp >= 0 ? '+' : '') + fmt(M.dexp, 1); V.vib = fmt(M.vib, 1);
    V.suC = n < 1e-5 ? fmt(n * 1e11) : '------'; V.sur = per ? fmt(26 / per, 2) : '0.00'; V.lr = fmt(g.logRate, 2); V.per = per ? fmt(per) : '∞';
    V.thMW = fmt(g.thermalMW); V.qSgT = fmt(qT); V.pN = g.pumpOn.filter(Boolean).length; V.fpN = g.feedPumps; V.fwT = fmt(g.feedFlow * 3.6);
    V.rpm = fmt(g.rpm); V.rpmRef = fmt(g.rpmRef); V.gvP = fmt(g.gv * 100, 1); V.grid = '50.00'; V.bRate = fmt((sim.__mkr || 0.0003) * 3600, 2);
    V.lubeP = fmt(M.lube.p, 2); V.ehcP = fmt(M.ehc.p, 1); V.glP = fmt(M.gland.p, 2); V.tgRpm = fmt(M.tgRpm, 1); V.cpF = fmt(f.cpFlowTph);
    V.pol0 = fmt(f.pol[0].cap * 100); V.pol1 = fmt(f.pol[1].cap * 100); V.azWhy = g.azReason || '—';
    for (j = 0; j < 4; j++) {
      var r = g.pumpRpm[j] / 1000;
      V['prpm' + j] = fmt(g.pumpRpm[j]); V['mA' + j] = fmt(g.pumpOn[j] ? 250 + 340 * r * r * r : 0); V['mB' + j] = fmt(30 + 32 * r); V['mS' + j] = fmt(40 + 25 * r);
      V['sL' + j] = fmt(g.sgLevel[j], 2); V['sQ' + j] = fmt(g.qSg[j]); V['sV' + j] = fmt(g.feedValve[j] * 100);
    }
    for (j = 0; j < 4; j++) V['cw' + (j + 1) + 'f'] = fmt(42 * drF['cw' + (j + 1)]);
    var nOn = g.pumpOn.filter(Boolean).length;
    var spMax = Math.max.apply(null, g.sgP), t1 = [npc, per || 0, g.p1, g.p1, g.p1, g.pzrLevel * 100, g.subcool, nOn, sgMin, g.steamP, spMax];
    var u1 = ['%', 's', 'MPa', 'MPa', 'MPa', '%', '℃', '台', 'm', 'MPa', 'MPa'], d1 = [1, 0, 2, 2, 2, 0, 1, 0, 2, 2, 2];
    SD1.forEach(function (row, k) { V[row[2]] = (k === 1 && !per) ? '∞ s' : fmt(t1[k], d1[k]) + ' ' + u1[k]; });
    var t2 = [npc, g.p1, spMax, npc], u2 = ['%', 'MPa', 'MPa', '%'], d2 = [1, 2, 2, 1];
    SD2.forEach(function (row, k) { V[row[2]] = fmt(t2[k], d2[k]) + ' ' + u2[k]; });
    PPSHold.nums(sim, V);
    [].forEach.call(root.querySelectorAll('[data-bv]'), function (el) { var k = el.dataset.bv; if (k in V && el.textContent !== String(V[k])) el.textContent = V[k]; });
    [].forEach.call(root.querySelectorAll('[data-bm]'), function (el) { var k = el.dataset.bm; if (k in NUM) PPPut.S(el, 'left', PPPut.P(clamp((NUM[k] - +el.dataset.lo) / (+el.dataset.hi - +el.dataset.lo) * 100, 0, 100))); });
    var br = sim.__mkr || 0.0003;
    var O = {
      g10I: g.rodTarget ? g.rodTarget[9] < g.rod[9] - 0.001 : false, g10O: g.rodTarget ? g.rodTarget[9] > g.rod[9] + 0.001 : false, sqI: sim._seq < 0, sqO: sim._seq > 0,
      armOn: g.armOn, armOff: !g.armOn, armN: g.armMode === 'N', armT: g.armMode === 'T',
      mkD: g.makeup === 'dilute', mkB: g.makeup === 'borate', mkO: g.makeup === 'off', mr1: br < 0.0002, mr2: br >= 0.0002 && br < 0.0006, mr3: br >= 0.0006,
      pzA: g.pzrAuto, pzM: !g.pzrAuto, lvA: g.pzrLvlAuto, lvM: !g.pzrLvlAuto, rhrOn: g.rhrOn, rhrOff: !g.rhrOn, auxOn: g.auxFeed, auxOff: !g.auxFeed,
      fpUpO: g.feedPumps > 0, fpDnO: g.feedPumps === 0, fwA: g.feedAuto, fwM: !g.feedAuto,
      s0: g.speedTarget === 0, s1500: g.speedTarget > 0 && g.speedTarget < 3000, s3000: g.speedTarget === 3000, a1: g.accel < 3.5, a3: g.accel >= 3.5 && g.accel < 7.5, a6: g.accel >= 7.5,
      lubeOn: M.lube.run, lubeOff: !M.lube.run, ehcOn: M.ehc.run, ehcOff: !M.ehc.run, drnO: M.drainOpen, drnC: !M.drainOpen, auxO: M.auxSt, auxC: !M.auxSt,
      glOn: M.gland.run, glOff: !M.gland.run, tgOn: M.tgear, tgOff: !M.tgear, tgTr: g.tgTripped, avrOn: M.avr, avrOff: !M.avr, brkOn: g.brk, brkOff: !g.brk,
      vpOn: f.cond.vp, vpOff: !f.cond.vp, vbO: !!f.cond.vbOpen, vbC: !f.cond.vbOpen, pol0u: f.pol[0].use, pol0r: f.pol[0].regen > 0, pol1u: f.pol[1].use, pol1r: f.pol[1].regen > 0,
      dwOn: f.dw.run, dwOff: !f.dw.run && !(f.dw.regen > 0), dwRg: f.dw.regen > 0, mu1On: f.mu[0].run, mu1Off: !f.mu[0].run, mu2On: f.mu[1].run, mu2Off: !f.mu[1].run,
      azOn: g.scram, azRdy: !g.scram, pz1On: g.pz1, pz2On: g.pz2, upzOn: g.upz, upzRdy: !g.upz, geI: g.geIso, geN: !g.geIso, hpiOn: g.hpi,
      b0L: g.powerFrac > 1.04, b1L: g.p1 > 17.2, b2L: spMax > 7.6, b3L: g.powerFrac > 1.02
    };
    var sgMax = Math.max.apply(null, g.sgLevel), bruA = g.bruA.some(function (b) { return b > 0.02; }), hot = g.tCool > 260;
    PPPrLamps.set(O, [100.2, 100, 99.8].map(function (k) { return g.powerFrac * k; }), 104, 107, g.scram, /中性子出力 高/.test(g.azReason || ''));   // 104 % = ПЗ-1、107 % = АЗ
    Object.assign(O, {
      anN1: g.powerFrac > 1.04, anN2: !!g.alarms.PERIOD, anN3: g.logRate > 1, anN4: lgS > 5.4 && n < 1e-5, anN5: !g.armOn, anN6: g.makeup === 'borate', anN7: g.makeup === 'dilute', anN8: g.scram,
      anP1: nOn < 4, anP2: g.tOut > 330, anP3: g.subcool < 10, anP4: g.flowFrac < 0.9 && g.powerFrac > 0.02, anP5: g.rhrOn, anP6: g.rhrOn && g.decayFrac > 0.002, anP7: g.tCool > 320, anP8: g.tFuel > 1600,
      anZ1: g.p1 > 16.8, anZ2: g.p1 < 15.2 && hot, anZ3: g.pzrLevel > 0.8, anZ4: g.pzrLevel < 0.3, anZ5: g.pzrHeater > 0.95, anZ6: g.pzrSpray > 0.05, anZ7: !g.pzrAuto, anZ8: !g.pzrLvlAuto,
      anF1: sgMax > 0.4, anF2: sgMin < -0.4, anF3: spMax > 7.3, anF4: g.steamP < 6.3 && hot, anF5: g.bruK > 0.02, anF6: bruA, anF7: g.msiv.some(function (m) { return !m; }), anF8: g.auxFeed, anF9: g.feedPumps === 0, anFA: !g.feedAuto, anFB: sgMin < -0.8, anFC: g.steamP < 5.9 && hot,
      anG1: !g.brk, anG2: !M.avr, anG3: g.tgTripped, anG4: M.vib > 7, anG5: M.brgT > 90, anG6: M.lube.p < 0.08, anG7: !!g.alarms.VAC_LO, anG8: M.tgear && M.tgRpm > 0.5,
      anA1: g.scram, anA2: g.pz1, anA3: g.pz2, anA4: g.upz, anA5: g.hpi, anA6: g.msiv.some(function (m) { return !m; }), anA7: g.p1 < 14.5 && hot, anA8: spMax > 7.3
    });
    var azc = sim._azCause(), azk = g.trips.concat(azc ? azc.keys : []);   // 作動した信号 (復帰まで残す) と、今 設定値を超えている信号だけを点ける
    SD1.forEach(function (row, k) { O[row[2] + 'L'] = azk.indexOf(k) >= 0; });
    for (j = 0; j < 4; j++) { O['pon' + j] = g.pumpOn[j]; O['poff' + j] = !g.pumpOn[j]; O['msO' + j] = g.msiv[j]; O['msC' + j] = !g.msiv[j]; }
    for (j = 0; j < 4; j++) { var cwj = f.cond.cw[j]; O['cw' + (j + 1) + 'On'] = !!(cwj && cwj.run); O['cw' + (j + 1) + 'Off'] = !(cwj && cwj.run); }
    for (j = 0; j < 3; j++) { O['cp' + (j + 1) + 'On'] = f.cp[j].run; O['cp' + (j + 1) + 'Off'] = !f.cp[j].run; }
    [].forEach.call(root.querySelectorAll('.anng:not([data-fill])'), function (gd) {   // 最後の段の端数だけ予備窓で埋める (空の段は作らない)
      gd.dataset.fill = '1'; var n = gd.children.length;
      while (n % 4) { var sp = document.createElement('span'); sp.className = 'spare'; gd.appendChild(sp); n++; }
    });
    PPSHold.lamps(sim, O);
    [].forEach.call(root.querySelectorAll('[data-bo]'), function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); });
    if (vis('tbTab') && window.PPDial) {
      PPDial.set('c8dHz', g.brk ? 50 : g.rpm / 60); PPDial.set('c8dKv', M.avr && g.rpm > 2850 ? 24 : 0); PPDial.set('c8dMW', g.elecMW);
      var nd = $('c8syncN'); if (nd) nd.setAttribute('transform', 'rotate(' + (g.brk ? 0 : M.phase).toFixed(1) + ' 50 50)');
    }
    if (vis('recTab')) {
      PPFix.draw(S()); var ev = $('c8ev'); if (ev) PPPut.H(ev, g.events.slice().reverse().map(function (e) { return window.vverHms(e.t) + ' ' + e.msg; }).join('<br>') + (msg ? '<br>' + msg : ''));
      TR.c8trR = PENS.filter(function (p, k) { return penOn[k]; }).map(function (p) { return P(p[2], p[3], p[1], p[4], G(p[5]), /^(MPa|比|m|lg|mm\/s|%\/s)$/.test(p[1]) ? 1 : 0); });
    }
    [].forEach.call(root.querySelectorAll('canvas'), function (cv) { if (TR[cv.id]) drawTrend(cv, TR[cv.id]); });
  }

  var lastSimT = null, auxSim = null;
  function syncAux(sim) { if (sim !== auxSim) { if (auxSim) { resetAux(sim); hist.length = 0; lastSimT = sim.t; } auxSim = sim; feedEngine(sim); } }   // 初期条件を選び直した時
  var aux = window.__vver1200Bop = window.PPBopCommon.mpAux(M, fc, step, function () { syncAux(S()); });   // マルチプレイ (js/mp-plant.js) が補機の状態を送る
  setInterval(function () {
    var sim = S(); if (!sim) return; var g = sim.getState();
    syncAux(sim);
    var dt = lastSimT == null ? 0 : clamp(g.t - lastSimT, 0, 30); lastSimT = g.t;
    if (dt > 0) aux.step(dt);
    if (!hist.length || g.t - hist[hist.length - 1].t >= 1 || g.t < hist[hist.length - 1].t) {
      if (hist.length && g.t < hist[hist.length - 1].t) hist = [];
      hist.push({ t: g.t, nP: g.powerFrac * 100, lgN: Math.log10(Math.max(g.powerFrac, 1e-10)), xe: g.xeRel, g9: g.rod[9] * 100, tOut: g.tOut, tIn: g.tIn, p1: g.p1, pzL: g.pzrLevel * 100,
        flow: g.flowFrac * 100, sgL: sum(g.sgLevel) / 4, stP: g.steamP, fw: g.feedFlow * 3.6, daL: fc.state.da.level,
        rpm: g.rpm, vac: g.vacuum, vib: M.vib, mw: g.elecMW, lr: g.logRate, th: g.thermalMW, pr: sum(g.pumpRpm) / 4, qT: sum(g.qSg), pzH: g.pzrHeater * 100, pzS: g.pzrSpray * 100, chg: g.charging * 100, sub: g.subcool, sgMin: Math.min.apply(null, g.sgLevel), fvA: sum(g.feedValve) / 4 * 100, stF: g.steamFlow * 3.6, dH: g.decayFrac * MWT });
      if (hist.length > SPAN + 10) hist.shift();
    }
    render();
  }, 250);
  // タブを開いたらすぐ中身を書く(次の 0.25 秒を待つと、空の表示が一瞬見え、窓の数字の位置合わせ js/bezel.js も空のまま測ってずれる)
  document.addEventListener('click', function () { setTimeout(function () { if (S()) render(); }, 0); }, true);
  window.__v9bop = { fc: fc, M: M, act: act, step: step };
})();
