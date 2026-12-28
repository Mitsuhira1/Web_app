/* 5号機 CANDU 6 サブタブ (核計装・停止系 / 1次系・SG / タービン・復水器 / 記録・保守) を 4号機と同じ密度の盤にする。
 * 盤部品は 4号機 (bn800-tabs.js) と同じ: 銘板・目盛付き帯指示計 (edgemeter.js)・照光押ボタン・7セグ窓・丸計器 (PPDial)・同期検定器・調節計 (PPSMA)・多軸目盛付き記録計。
 * 復水・純水・脱気器・循環水は全号機共通の PPBopCommon.createFeedCond を CANDU 6 の蒸気・給水流量で動かす。タービン補機はこのファイルのモデル。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.candu6Sim(); };
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, t, dt, tau) { return v + (t - v) * (1 - Math.exp(-dt / tau)); }
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  var icId = (new URLSearchParams(location.search).get('ic')) || 'rated';
  var cold = icId === 'cold';
  var RATED_TPH = 1030 * 3.6;

  /* ---------------- モデル ---------------- */
  var fc = window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, cold: cold, daRatedP: 0.46, hwCtl: true });
  function initM(cold) { return {
    lube: { run: !cold, p: cold ? 0 : 0.15 }, ehc: { run: !cold, p: cold ? 0 : 11.0 },
    drainOpen: cold, auxSt: !cold, gland: { run: !cold, p: cold ? 0 : 0.03 },
    tgear: cold, tgRpm: 0, avr: !cold,
    vib: cold ? 0.4 : 1.2, dexp: cold ? 0 : 0.4, brgT: cold ? 25 : 62, metT: cold ? 30 : 250, phase: 0
  }; }
  var M = initM(cold);
  Object.defineProperty(M, 'fc', { get: function () { return fc.state; } });
  if (window.PPDrive) PPDrive.wrap(M);
  // 初期条件を選び直した時は、補機も新しい計算の状態に合わせて初めの状態に戻す
  function resetAux(sim) { cold = !!(sim.ic && sim.ic.id === 'cold'); Object.assign(M, initM(cold)); if (window.PPDrive) PPDrive.reset(M); fc.restore(window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, cold: cold, daRatedP: 0.46, hwCtl: true }).serialize()); }
  var cwSim = null, cwLast = false;
  function feedEngine(sim, r) {
    sim.cwN = fc.state.cond.cw.reduce(function (n, c) { return n + (window.PPDrive ? PPDrive.f(c, 'run') : +c.run); }, 0);   // 台数の代わりに回転の合計
    if (r) sim.condAir = r.airKPa;
    sim.daLevel = fc.state.da.level; sim.daP = fc.state.da.press;
    sim.oilOk = M.lube.p > 0.08; sim.ehcOk = M.ehc.p > 7; sim.avrOk = M.avr;
  }
  function step(dt) {
    var sim = S(), g = sim.getState();
    var stTph = g.steamFlow * 3.6, fwTph = g.feedFlow * 3.6;
    var cwN = fc.state.cond.cw.filter(function (c) { return c.run; }).length;
    if ((cwN > 0) !== !!sim.cwOn) {
      // 主操作盤の 循環水 入/切 や母線の電圧低下で変わった時はポンプ側を合わせ、復水器の盤のポンプで変わった時はエンジン側を合わせる
      if (sim === cwSim && !!sim.cwOn !== cwLast) fc.state.cond.cw.forEach(function (c, i) { c.run = !!sim.cwOn && i < 2; });   // 入 = 2 台
      else sim.setCW(cwN > 0);
    }
    cwSim = sim; cwLast = !!sim.cwOn;
    sim.cwRun = sim.cwOn ? fc.state.cond.cw.map(function (c) { return !!c.run; }) : null;
    if (sim._fhas && sim._fhas('sbo')) fc.state.cp.forEach(function (c) { c.run = false; });   // 全交流電源喪失: 復水ポンプも止まる
    // 復水器に入るのはタービンの排気と CSDV の蒸気。大気へ出した分 (ASDV・安全弁) は戻らない
    var drv = window.PPDrive ? PPDrive.begin(M, PPDrive.DEV.m710) : null;   // 起動・開閉の途中の補機(js/drive.js)
    if (S().pvPos) fc.state.cond.vbOpen = S().pvPos('vb') > 0.1;
    var r = fc.step(dt, { sim: sim, cwGuard: true, steamFlowTph: Math.min(stTph, g.condFlow * 3.6), feedFlowTph: fwTph, auxSt: M.auxSt, bypassFlowTph: 0, airOnly: true, gland: M.gland.p > 0.01, vpBroken: !fc.state.cp.some(function (c) { return c.run; }) });
    M.lube.p = relax(M.lube.p, M.lube.run ? 0.15 : 0, dt, 4);
    M.ehc.p = relax(M.ehc.p, M.ehc.run ? 11.0 : 0, dt, 6);
    M.gland.p = relax(M.gland.p, M.gland.run && M.auxSt ? 0.03 : 0, dt, 8);
    // 計算 (engine-candu6.js) へ渡す: 循環水の台数・復水器に溜まった空気・脱気器・タービンの油・励磁
    feedEngine(sim, r);
    if (g.rpm < 10) M.tgRpm = M.tgear && M.lube.run ? Math.min(4, M.tgRpm + 0.1 * dt) : Math.max(0, M.tgRpm - 0.07 * dt);
    else M.tgRpm = 0;
    var rpm = Math.max(g.rpm, M.tgRpm);
    M.vib = relax(M.vib, 0.4 + rpm / 1800 * 0.8 + (M.lube.p < 0.08 && rpm > 50 ? 6 : 0) + (Math.abs(rpm - 1000) < 120 ? 1.6 : 0), dt, 5);
    M.brgT = relax(M.brgT, 25 + rpm / 1800 * 37 + (M.lube.p < 0.08 && rpm > 50 ? 80 : 0), dt, 60);
    M.metT = relax(M.metT, g.rpm > 100 || g.steamFlow > 50 ? 150 + 100 * clamp(g.steamFlow / 1030, 0, 1) : 30, dt, 900);   // 飽和蒸気タービン (約 260 ℃)
    M.dexp = relax(M.dexp, (M.metT - 30) / 220 * 0.4 - (M.gland.p < 0.01 && g.vacuum > 50 ? 1.2 : 0), dt, 300);
    M.phase = (M.phase + (g.brk ? 0 : (g.rpm / 1800 * 60 - 60) * 360 * dt)) % 360;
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
  var i;

  /* ---- 核計装・反応度 ---- */
  var nis = '<div class="c8v"><div class="vgrid g3c">';
  nis += '<div class="col"><div class="panel fix">' + ttl('起動計装 (BF3 計数管)', '12-11') + strip('12-12', 'SU-1 計数率', 'su1', 0, 6, 'lg cps', rzH(90)) + strip('12-13', 'SU-2 計数率', 'su2', 0, 6, 'lg cps', rzH(90)) +
    '<div class="fz">' + kv('計数', 'suC', 'cps') + kv('起動率', 'sur', 'dpm') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('電離箱 (対数出力・対数率)', '12-21') + strip('12-22', 'IC-D 対数出力', 'icD', -7, 1, 'lg', rzH(92)) + strip('12-23', 'IC-E 対数出力', 'icE', -7, 1, 'lg', rzH(92)) +
    strip('12-24', 'IC-F 対数出力', 'icF', -7, 1, 'lg', rzH(92)) + '<div class="fz">' + kv('対数率', 'lr', '%/s') + kv('周期', 'per', 's') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('炉内検出器 (RRS 出力)', '12-31');
  ['1–4', '5–7', '8–11', '12–14'].forEach(function (z, j) { nis += strip('12-3' + (j + 2), '区画 ' + z, 'zp' + j, 0, 125, '%', rzH(86)); });
  nis += '<div class="fz">' + kv('熱出力', 'thMW', 'MW') + kv('崩壊熱', 'dH', 'MW') + '</div></div>' + PPSHold.panel() + '</div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('反応度 内訳', '13-41') + strip('13-42', '反応度装置', 'rDev', -60, 20, 'mk') + strip('13-43', 'Xe', 'rXe', -40, 10, 'mk') +
    strip('13-44', '燃料温度', 'rFu', -10, 10, 'mk') + strip('13-45', '冷却材温度', 'rCo', -10, 10, 'mk') + strip('13-46', 'ボイド', 'rVo', -5, 15, 'mk') + strip('13-47', '減速材温度', 'rMo', -10, 10, 'mk') +
    strip('13-48', '合計', 'rTot', -5, 5, 'mk') + '</div>';
  nis += '<div class="panel fix">' + ttl('液体ゾーン制御 (14 区画 水位 %)', '13-31') + '<div class="zgrid">';
  for (i = 0; i < 14; i++) nis += (i === 7 ? '' : '') + '<span class="lab lh">' + (i + 1) + '</span>' + (i % 7 === 6 ? zrow(i - 6) : '');
  function zrow(a) { var h = ''; for (var j = a; j < a + 7; j++) h += '<span class="dig"><span data-bv="z' + j + '">0</span><span class="unit">%</span></span>'; return h; }
  nis += '</div>' + strip('13-32', 'ゾーン水位 平均', 'lzc', 0, 100, '%', rzL(10) + rzH(90)) + '</div>';
  nis += '<div class="panel grow">' + ttl('調整棒 7 バンク (挿入)', '13-51');
  for (i = 0; i < 7; i++) nis += strip('13-5' + (i + 2), 'バンク ' + (i + 1), 'adj' + i, 0, 100, '%');
  nis += '<div class="pps-cells">' + cell('調整棒 全', 'adj-in', '挿入', 'adjIn', 'adj-out', '引抜', 'adjOut') + '</div></div></div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('機械式制御吸収体 MCA', '13-61');
  for (i = 0; i < 4; i++) nis += strip('13-6' + (i + 2), 'MCA-' + (i + 1), 'mca' + i, 0, 100, '%');
  nis += '<div class="pps-cells">' + cell('MCA', 'mca-in', '挿入', 'mcaIn', 'mca-out', '引抜', 'mcaOut') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('RRS', '13-71') + '<div class="pps-cells">' +
    '<div><span class="lab">RRS</span><button data-bact="rrs-m" data-bo="rrsM">手動</button><button data-bact="rrs-a" data-bo="rrsA">自動</button></div>' +
    '<div><span class="lab">出力降下</span><span class="grow">' + ind('セット バック', 'sbOn') + ind('ステップ バック', 'stbOn', 'rd') + '</span></div></div></div>';
  nis += rec('c8trN', '13-81', [['中性子出力 (lg)', '#b8321f'], ['中性子出力', '#27407e'], ['Xe', '#2d7a36'], ['ゾーン水位', '#8a5a14']], PPPrLamps.html(['ROP-D', 'ROP-E', 'ROP-F'])) + '</div>';
  nis += '</div></div>';

  /* ---- 1次系 (重水) ---- */
  var pri = '<div class="c8v"><div class="vgrid g3p">';
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次ポンプ HTP', '31-01', nrun('pN')) + strip('31-02', '1 次 流量', 'flow', 0, 120, '%', rzL(25)) + '<div class="pps-cells winb c4">';
  for (i = 0; i < 4; i++) pri += cell('HTP-' + (i + 1), 'htp-start-' + i, '起動', 'pon' + i, 'htp-stop-' + i, '停止', 'poff' + i, 'prpm' + i, 'rpm', 1);
  pri += '</div></div>';
  pri += '<div class="panel fix">' + ttl('HTP 電動機', '31-61') + '<div class="lp4"><span></span>';
  for (i = 1; i <= 4; i++) pri += '<span class="lh">HTP-' + i + '</span>';
  [['A', 'A', '電動機 電流'], ['B', '℃', '軸受 温度'], ['S', '℃', 'シール 温度']].forEach(function (r) {
    pri += '<span class="lab">' + r[2] + '</span>';
    for (var j = 0; j < 4; j++) pri += '<span class="dig"><span data-bv="m' + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
  });
  pri += '</div></div>';
  pri += '<div class="panel grow">' + ttl('熱輸送系 ヘッダ', '31-11') + strip('31-12', '入口ヘッダ', 'tIn', 200, 330, '℃', rzH(85)) + strip('31-13', '出口ヘッダ', 'tOut', 200, 330, '℃', rzH(90)) +
    strip('31-14', '冷却材 平均', 'tCool', 200, 330, '℃', rzH(88)) + strip('31-15', '出口 乾き度', 'void', 0, 10, '%', rzH(40)) + strip('31-16', '1 次 圧力', 'htP', 6, 12, 'MPa', rzL(30) + rzH(78)) +
    '<div class="fz">' + kv('SG 伝熱 計', 'qSgT', 'MW') + kv('熱出力', 'thMW', 'MW') + '</div></div>';
  pri += '<div class="panel fix">' + ttl('停止時冷却 SDC', '34-01') + strip('34-02', '冷却材 平均', 'tCool2', 0, 330, '℃') +
    '<div class="pps-cells">' + cell('SDC ポンプ', 'sdc-on', '入', 'sdcOn', 'sdc-off', '切', 'sdcOff', null, null, 1) + '</div></div></div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('加圧器 (1 次圧制御)', '33-01') + strip('33-02', '1 次 圧力', 'htP', 6, 12, 'MPa', rzL(30) + rzH(78)) + strip('33-03', '加圧器 水位', 'pzL', 0, 100, '%', rzL(10) + rzH(85)) +
    strip('33-04', 'ヒータ 出力', 'pzH', 0, 100, '%') + strip('33-05', 'ブリード弁', 'pzB', 0, 100, '%') +
    '<div class="spd-wrap" style="justify-content:flex-start;gap:14px;align-items:center"><div class="spd-left" style="flex:none"><div class="pps-cells"><div><span class="lab">圧力制御</span><button data-bact="pz-m" data-bo="pzM">手動</button><button data-bact="pz-a" data-bo="pzA">自動</button></div></div></div>' +
    '<div class="ma-bank"><div class="ma" data-ma="c8ht"></div><div class="ma" data-ma="c8bl"></div></div></div></div>';
  pri += '<div class="panel fix">' + ttl('炉心', '31-17') + strip('31-18', '中性子出力', 'nP', 0, 120, '%', rzH(92)) + strip('31-19', '燃料 平均温度', 'tF', 0, 2000, '℃', rzH(88)) +
    strip('31-20', '崩壊熱', 'dH', 0, 150, 'MW') + '</div>';
  pri += '<div class="panel grow">' + ttl('減速材 (重水)', '35-01') + strip('35-02', '減速材 温度', 'tMod', 40, 100, '℃', rzH(78)) + strip('35-03', '減速材 毒物', 'modP', 0, 100, '%') +
    strip('35-04', 'SDS2 毒物', 'sds2', 0, 100, '%') + '<div class="pps-cells">' + cell('減速材 浄化', 'pur-on', '入', 'purOn', 'pur-off', '切', 'purOff') +
    cell('毒物 添加', 'poi-on', '入', 'poiOn', 'poi-off', '切', 'poiOff') +
    '<div data-u="5"><span class="lab">保証停止</span><span class="grow">' + ind('保証', 'gssOn') + '</span><button data-bact="gss-set" data-bo="gssS">投入</button><button data-bact="gss-rel" data-bo="gssR">解除</button></div></div></div></div>';
  pri += '</div></div>';

  /* ---- SG・給水 ---- */
  var sg = '<div class="c8v"><div class="vgrid g3p">';
  sg += '<div class="col"><div class="panel fix">' + ttl('蒸気発生器 SG', '36-01') + '<div class="lp4"><span></span>';
  for (i = 1; i <= 4; i++) sg += '<span class="lh">SG-' + i + '</span>';
  [['L', 'm', '水位'], ['Q', 'MW', '伝熱'], ['V', '%', '給水弁']].forEach(function (r) {
    sg += '<span class="lab">' + r[2] + '</span>';
    for (var j = 0; j < 4; j++) sg += '<span class="dig"><span data-bv="s' + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
  });
  sg += '</div>';
  for (i = 0; i < 4; i++) sg += strip('36-1' + (i + 1), 'SG-' + (i + 1) + ' 水位', 'sgL' + i, -2, 2, 'm', rzL(20) + rzH(80));
  sg += '<div class="marow4">';
  for (i = 0; i < 4; i++) sg += '<div class="ma" data-ma="c8fv' + i + '"></div>';
  sg += '</div></div>';
  sg += '<div class="panel fix">' + ttl('SG 伝熱', '36-21');
  for (i = 0; i < 4; i++) sg += strip('36-2' + (i + 2), 'SG-' + (i + 1) + ' 伝熱', 'sQ' + i, 0, 600, 'MW');
  sg += '</div><div class="panel grow">' + ttl('主蒸気', '41-01') + strip('41-02', '主蒸気 圧力', 'stP', 0, 6, 'MPa', rzH(85)) + strip('41-03', '主蒸気 温度', 'stT', 0, 300, '℃') +
    strip('41-04', '主蒸気 流量', 'stF', 0, 4000, 't/h') + '</div></div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('脱気器', '38-01') + strip('38-02', '水位', 'daL', 0, 3.2, 'm', rzL(16) + rzH(90)) + strip('38-03', '圧力', 'daP', 0, 1, 'MPa', rzL(20)) +
    strip('38-04', '水位調整弁', 'daLv', 0, 100, '%') + '</div>';
  sg += '<div class="panel fix">' + ttl('主給水', '37-01', nrun('fpN')) +
    strip('37-05', '給水 流量', 'fwF', 0, 4000, 't/h') + strip('37-06', '給水弁 平均', 'fwV', 0, 100, '%') + strip('37-02', '給水 温度', 'fwTemp', 0, 250, '℃') +
    '<div class="spd-wrap" style="align-items:center;margin-top:4px"><div class="spd-left"><div class="pps-cells winb">' + cell('給水ポンプ', 'fp-up', '起動', 'fpUpO', 'fp-dn', '停止', 'fpDnO', 'fwT', 't/h', 1) +
    cell('給水制御', 'fw-man', '手動', 'fwM', 'fw-auto', '自動', 'fwA') + '</div></div><div class="ma-bank"><div class="ma" data-ma="c8fw"></div></div></div></div>';
  sg += '<div class="panel fix">' + ttl('蒸気放出 ASDV', '42-21') + strip('42-22', '主蒸気 圧力', 'stP', 0, 6, 'MPa', rzH(85)) + strip('42-23', 'CSDV 開度', 'cdP', 0, 100, '%') +
    strip('42-24', 'ASDV 開度', 'asP', 0, 100, '%') + '<div class="pps-cells">' + cell('急速冷却 MSSV', 'ms-open', '開', 'msO', 'ms-close', '閉', 'msC') + '</div></div>' +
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
    cell('EHC 制御油', 'ehc-start', '起動', 'ehcOn', 'ehc-stop', '停止', 'ehcOff', 'ehcP', 'MPa', 1) +
    cell('ドレン', 'tdrain-open', '開', 'drnO', 'tdrain-close', '閉', 'drnC') +
    cell('補助蒸気', 'auxst-open', '開', 'auxO', 'auxst-close', '閉', 'auxC') +
    cell('グランド蒸気', 'gland-start', '起動', 'glOn', 'gland-stop', '停止', 'glOff', 'glP', 'MPa', 1) +
    cell('ターニング', 'tgear-on', '入', 'tgOn', 'tgear-off', '切', 'tgOff', 'tgRpm', 'rpm') + '</div></div>';
  tb += '<div class="panel fix">' + ttl('振動・伸び差', '52-21') +
    strip('52-22', '振動', 'vib', 0, 10, 'mm/s', rzH(71)) + strip('52-23', '伸び差', 'dexp', -4, 4, 'mm', rzL(13) + rzH(87)) +
    strip('52-24', '軸受温度', 'brgT', 0, 120, '℃', rzH(75)) + strip('52-25', '車室温度', 'metT', 0, 300, '℃') + '</div>' + HWCP + POL + '</div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('昇速・負荷制御 (1800 rpm)', '53-01') +
    '<div class="kv4"><span class="lab">回転数</span><span class="dig big"><span data-bv="rpm">0</span><span class="unit">rpm</span></span><span class="lab">速度基準</span><span class="dig w104"><span data-bv="rpmRef">0</span><span class="unit">rpm</span></span></div>' +
    '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells">' +
    '<div><span class="lab">速度目標</span><span class="brow b3"><button data-bact="spd-0" data-bo="s0">0</button><button data-bact="spd-900" data-bo="s900">900</button><button data-bact="spd-1800" data-bo="s1800">1800</button></span></div>' +
    '<div><span class="lab">昇速率</span><span class="brow b3"><button data-bact="acc-1" data-bo="a1">遅</button><button data-bact="acc-3" data-bo="a3">中</button><button data-bact="acc-6" data-bo="a6">速</button></span></div>' +
    '<div><span class="lab">運転モード</span><span class="brow b2"><button data-bact="mode-a" data-bo="modeA">代替</button><button data-bact="mode-n" data-bo="modeN">通常</button></span></div>' +
    '<div><span class="lab">タービン</span><span class="brow b2"><button data-bact="tg-trip" data-lens="rd" data-bo="tgTr">TG トリップ</button><button data-bact="tg-reset">TG 復帰</button></span></div>' +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="c8ld"></div><div class="ma" data-ma="c8lr"></div></div></div></div>';
  tb += '<div class="panel grow">' + ttl('発電機', '54-01') + '<div class="gdials"><div><svg viewBox="0 0 100 100" id="c8dHz"></svg><span class="lab">周波数</span></div>' +
    '<div><svg viewBox="0 0 100 100" id="c8dKv"></svg><span class="lab">電圧</span></div><div><svg viewBox="0 0 100 100" id="c8dMW"></svg><span class="lab">電力</span></div></div>' +
    '<div class="genlow"><div class="syncwrap"><svg viewBox="0 0 100 100" id="c8sync"></svg><div class="lab" style="text-align:center">同期検定器</div></div><div class="gsw"><div class="kvc">' +
    '<div class="kv"><span class="lab">系統</span><span class="dig w104"><span data-bv="grid">60.00</span><span class="unit">Hz</span></span></div>' +
    '<div class="kv"><span class="lab">ガバナ弁</span><span class="dig w104"><span data-bv="gvP">0</span><span class="unit">%</span></span></div></div>' +
    '<div class="gsw-row"><div class="pps-cells"><div><span class="lab">励磁 AVR</span><button data-bact="avr-on" data-bo="avrOn">入</button><button data-bact="avr-off" data-bo="avrOff">切</button></div>' +
    '<div><span class="lab">遮断器</span><span class="brow b2"><button data-bact="brk-open" data-bo="brkOff">開放</button><button data-bact="brk-close" data-bo="brkOn">投入</button></span></div></div></div></div></div></div></div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('復水器', '55-01') + strip('55-02', '復水器真空', 'vac', 0, 100, 'kPa', rzL(60)) + '<div class="pps-cells winb">';
  for (i = 1; i <= 3; i++) tb += cell('循環水 ' + i, 'cw-start-' + i, '起動', 'cw' + i + 'On', 'cw-stop-' + i, '停止', 'cw' + i + 'Off', 'cw' + i + 'f', 'km³/h', 1);
  tb += cell('空気抽出器', 'vp-start', '起動', 'vpOn', 'vp-stop', '停止', 'vpOff', null, null, 1) + vcell('真空破壊弁', 'vb-open', 'vbO', 'vb-close', 'vbC') +
    cell('補給 1', 'mu-start-1', '起動', 'mu1On', 'mu-stop-1', '停止', 'mu1Off', null, null, 1) + cell('補給 2', 'mu-start-2', '起動', 'mu2On', 'mu-stop-2', '停止', 'mu2Off', null, null, 1) + '</div></div>';
  tb += '<div class="panel fix">' + ttl('蒸気放出 CSDV・ASDV', '42-01') + strip('42-02', '主蒸気 圧力', 'stP', 0, 6, 'MPa', rzH(85)) + strip('42-03', 'CSDV 流量', 'cdF', 0, 3000, 't/h') +
    '<div class="ma-bank" style="margin-top:4px"><div class="ma" data-ma="c8cd"></div><div class="ma" data-ma="c8as"></div></div></div>';
  tb += '</div>';
  tb += '</div></div>';

  /* ---- 停止系 SDS1/2 ---- */
  var SD1 = [['局所過出力 (ROP)', '122 %', 'a0'], ['中性子束対数変化率高', '10 %/s', 'a1'], ['1次冷却材圧力高', '10.7 MPa', 'a2'], ['1次冷却材圧力低', '8.6 MPa', 'a3'], ['1次冷却材流量低', '70 %', 'a4'], ['蒸気発生器水位低', '−1.2 m', 'a5'], ['加圧器水位低', '8 %', 'a6'], ['減速材温度高', '87 ℃', 'a7']];
  var SD2 = [['局所過出力', '125 %', 'b0'], ['中性子束対数変化率高', '15 %/s', 'b1'], ['1次冷却材圧力高', '11.0 MPa', 'b2'], ['1次冷却材圧力低', '7.0 MPa', 'b3'], ['蒸気発生器水位低低', '−1.6 m', 'b4']];
  function aztbl(rows) {
    var h = '<div class="azt"><span class="lh">信号</span><span class="lh">設定値</span><span class="lh">現在値</span><span class="lh">動作</span>';
    rows.forEach(function (r) { h += '<span class="lab">' + r[0] + '</span><span class="lab sv">' + r[1] + '</span><span class="dig"><span data-bv="' + r[2] + '">0</span></span>' + ind('動作', r[2] + 'L', 'rd'); });
    return h + '</div>';
  }
  function chTest(sys, ch) {   // 運転中のチャネル試験 (SDS1 = D・E・F、SDS2 = G・H・J)
    var b = '', l = ''; ch.split('').forEach(function (c, k) { b += '<button data-bact="ch' + sys + '-' + k + '" data-bo="ct' + sys + k + '">' + c + '</button>'; l += ind(c, 'cl' + sys + k, 'rd'); });
    return '<div><span class="lab">SDS' + sys + ' チャネル 試験</span><span class="brow b3">' + b + '</span></div><div><span class="lab">チャネル 作動</span><span class="grow">' + l + '</span></div>';
  }
  var saf = '<div class="c8v"><div class="vgrid g3c">';
  saf += '<div class="col"><div class="panel fix">' + ttl('SDS1 (停止棒 28 本) 信号', '63-11') + aztbl(SD1) + '</div>';
  saf += '<div class="panel fix">' + ttl('SDS1 停止棒', '63-12') + strip('63-13', '停止棒 挿入', 'sds1', 0, 100, '%') +
    '<div class="pps-cells"><div><span class="lab">SDS1</span><span class="grow">' + ind('作動', 's1On', 'rd') + ind('待機', 's1Rdy', 'gn') + '</span></div>' +
    chTest(1, 'DEF') + '</div>' + strip('63-14', '選択棒 挿入', 'rodP', 0, 100, '%') +
    '<div style="display:flex;justify-content:space-between;align-items:center"><div class="pps-cells"><div><span class="lab">停止棒 選択</span><span class="brow b2"><button data-bact="rod-prev">前</button><button data-bact="rod-next">次</button></span></div>' +
    '<div data-u="3"><span class="lab">部分 落下</span><span class="brow b2"><button data-bact="rod-test" data-bo="rodT">試験</button></span></div>' +
    '<div data-u="3"><span class="lab">SDS1 復帰</span><span class="brow b2"><button data-bact="rst1">復帰</button></span></div></div>' +
    '<div style="display:flex;align-items:center;gap:10px"><span class="lab">停止棒 番号</span><span class="dig"><span data-bv="rodN">1</span></span></div></div></div>';
  saf += ann('62-41', [['SDS1 作動', 'anA1'], ['SDS2 作動', 'anA2'], ['出力 高', 'anA3'], ['対数率 高', 'anA4'], ['1 次 圧力 高', 'anA5'], ['1 次 圧力 低', 'anA6'], ['1 次 流量 低', 'anA7'], ['SG 水位 低', 'anA8'], ['加圧器 水位 低', 'anA9'], ['ステップバック', 'anAA'], ['セットバック', 'anAB'], ['停止時冷却 運転', 'anAC']]) + '</div>';
  saf += '<div class="col"><div class="panel fix">' + ttl('SDS2 (ガドリニウム注入 6 ノズル) 信号', '63-21') + aztbl(SD2) + '</div>';
  saf += '<div class="panel fix">' + ttl('SDS2 毒物注入', '63-22') + strip('63-23', '減速材の毒物', 'sds2', 0, 100, '%') +
    '<div class="pps-cells"><div><span class="lab">SDS2</span><span class="grow">' + ind('作動', 's2On', 'rd') + ind('待機', 's2Rdy', 'gn') + '</span></div>' +
    '<div data-u="3"><span class="lab">SDS2 手動</span><span class="brow b2"><button data-bact="sds2">SDS2 手動</button></span></div>' +
    '<div data-u="3"><span class="lab">SDS2 復帰</span><span class="brow b2"><button data-bact="rst2">復帰</button></span></div>' +
    cell('減速材 浄化', 'pur-on', '入', 'purOn', 'pur-off', '切', 'purOff') + '</div><div class="pps-cells">' + chTest(2, 'GHJ') + '</div></div>';
  saf += '<div class="panel fix">' + ttl('出力降下 (RRS)', '63-31') + '<div class="pps-cells"><div><span class="lab">状態</span><span class="grow">' + ind('セット バック', 'sbOn') + ind('ステップ バック', 'stbOn', 'rd') + '</span></div></div>' +
    strip('63-32', '出力目標', 'pSet', 0, 100, '%') + '</div>' +
    '</div>';
  saf += '<div class="col"><div class="panel fix">' + ttl('1 次系 状態', '62-31') + strip('62-32', '中性子出力', 'nP', 0, 120, '%', rzH(92)) + strip('62-33', '1 次 流量', 'flow', 0, 120, '%', rzL(25)) +
    strip('62-34', '1 次 圧力', 'htP', 6, 12, 'MPa', rzL(30) + rzH(78)) + strip('62-35', '出口ヘッダ', 'tOut', 200, 330, '℃', rzH(90)) + strip('62-36', 'SG 水位 最低', 'sgMin', -2, 2, 'm', rzL(20)) + '</div>' +
    rec('c8trY', '63-41', [['対数率', '#b8321f'], ['停止棒 挿入', '#27407e'], ['減速材の毒物', '#2d7a36'], ['加圧器 水位', '#8a5a14']]) + '</div>';
  saf += '</div></div>';

  /* ---- 記録・保守 ---- */
  var PENS = [['中性子出力', '%', 0, 120, '#b8321f', 'nP'], ['出口ヘッダ', '℃', 200, 330, '#27407e', 'tOut'], ['入口ヘッダ', '℃', 200, 330, '#4f7fc4', 'tIn'], ['1 次 流量', '%', 0, 120, '#2d7a36', 'flow'],
    ['1 次 圧力', 'MPa', 6, 12, '#8a5a14', 'htP'], ['加圧器 水位', '%', 0, 100, '#6a3d8f', 'pzL'], ['主蒸気 圧力', 'MPa', 0, 6, '#1f7a75', 'stP'], ['給水 流量', 't/h', 0, 4000, '#a0662b', 'fw'],
    ['電気出力', 'MW', 0, 800, '#c0398a', 'mw'], ['回転数', 'rpm', 0, 2000, '#555a5e', 'rpm'], ['ゾーン水位', '%', 0, 100, '#3b6e2a', 'lzc'], ['Xe', '比', 0, 2.5, '#9a7d16', 'xe'],
    ['中性子出力 (lg)', 'lg', -8, 1, '#2d7a36', 'lgN'], ['対数率', '%/s', -5, 15, '#c0398a', 'lr'], ['SG 水位 平均', 'm', -2, 2, '#b8321f', 'sgL'], ['脱気器 水位', 'm', 0, 3.2, '#1f7a75', 'daL'], ['復水器真空', 'kPa', 0, 100, '#9a7d16', 'vac'], ['振動', 'mm/s', 0, 10, '#8a5a14', 'vib'], ['崩壊熱', 'MW', 0, 150, '#555a5e', 'dH'], ['停止棒 挿入', '%', 0, 100, '#27407e', 's1'], ['減速材の毒物', '%', 0, 100, '#a0662b', 's2']];
  var penOn; try { penOn = JSON.parse(localStorage.getItem('pps-c8-pens')); } catch (e) { penOn = null; }
  if (!Array.isArray(penOn) || penOn.length !== PENS.length) penOn = PENS.map(function (p, j) { return [0, 4, 6, 8].indexOf(j) >= 0; });
  var recH = '<div class="c8v"><div class="vgrid g2r">';
  recH += '<div class="col"><div class="panel grow">' + ttl('記録計', '14-31') + '<div class="pensel">' +
    PENS.map(function (p, j) { return '<label class="lab"><input type="checkbox" data-pen="' + j + '"' + (penOn[j] ? ' checked' : '') + '><i style="background:' + p[4] + '"></i>' + p[0] + '</label>'; }).join('') +
    '</div><div class="tbox"><canvas id="c8trR"></canvas></div></div></div>';
  recH += '<div class="col"><div class="panel evp">' + ttl('事象記録', '14-11') + '<div class="evlog" id="c8ev"></div></div>' +
    PPFix.html(ttl, '5号機 CANDU 6') +
    '<div class="panel fix">' + ttl('保存・読込', '14-21') + '<div class="pps-cells">';
  for (i = 1; i <= 3; i++) recH += '<div><span class="lab">枠 ' + i + '</span><span class="brow b2"><button data-bact="slot-save-' + i + '">保存</button><button data-bact="slot-load-' + i + '">読込</button></span><span class="lab slotinfo" data-slot="' + i + '">空</span></div>';
  recH += '</div></div></div></div></div>';

  /* ---- 欄の割り付け(列ごとに上から。js/pack.js) ---- */
  var LAYOUT = {
    nis: [['12-11', '12-21', '12-31', '13-61'], ['13-41', '13-31', '13-51'], [['13-71'], '13-91', '13-81']],
    pri: [['31-01', '31-61', '31-11', '31-17'], ['33-01', '36-21', '41-01', '38-01'], ['36-01', '37-01']],
    tb: [['52-01', '52-21', '56-01', '56-11'], ['53-01', '54-01'], ['55-01', '42-01', '42-21']],
    saf: [['63-11', '63-12', '62-41'], ['63-21', '63-22', '63-31', '34-01'], ['62-31', '35-01', '63-41']]
  };
  var packed = window.PPSPack('c8v', { nis: nis, pri: pri, sg: sg, tb: tb, saf: saf }, LAYOUT);
  Object.keys(packed).forEach(function (v) { $(v + 'Tab').innerHTML = packed[v]; });
  $('recTab').innerHTML = recH;
  ['priTab', 'tbTab', 'nisTab', 'safTab', 'recTab'].forEach(function (id) { $(id).style.padding = '0'; });
  if (window.PPSMA && PPSMA.scan) PPSMA.scan(document);
  if (window.PPDial) {
    PPDial.fill('c8dHz', { min: 55, max: 65, major: 2, minor: 4, unit: 'Hz', digits: 0 });
    PPDial.fill('c8dKv', { min: 0, max: 30, major: 5, minor: 5, unit: 'kV', digits: 0 });
    PPDial.fill('c8dMW', { min: 0, max: 800, major: 200, minor: 4, unit: 'MW', digits: 0 });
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
    if ((m = /^htp-(start|stop)-(\d)$/.exec(a))) { m[1] === 'start' ? sim.pumpStart(+m[2]) : sim.pumpStop(+m[2]); return true; }
    if (a === 'adj-in' || a === 'adj-out') { for (var b = 0; b < 7; b++) sim.adjust(b, a === 'adj-in'); return true; }
    if (a === 'mca-in') { sim.mcaMove(true); return true; } if (a === 'mca-out') { sim.mcaMove(false); return true; }
    if (a === 'rrs-a') { sim.setRrsAuto(true); return true; } if (a === 'rrs-m') { sim.setRrsAuto(false); sim.lzcManual = sim.lzc; return true; }
    if (a === 'mode-a') { sim.setMode('alternate'); return true; } if (a === 'mode-n') { sim.setMode('normal'); return true; }
    if (a === 'pz-a') { sim.setHtPAuto(true); return true; } if (a === 'pz-m') { sim.setHtPAuto(false); return true; }
    if (a === 'sdc-on') { sim.setSdc(true); return true; } if (a === 'sdc-off') { sim.setSdc(false); return true; }
    if (a === 'pur-on') { sim.purify(true); return true; } if (a === 'pur-off') { sim.purify(false); return true; }
    if (a === 'gss-rel') { sim.gssRemove(); return true; } if (a === 'gss-set') { sim.gssApply(); return true; }
    if (a === 'poi-on') { sim.addPoison(true); return true; } if (a === 'poi-off') { sim.addPoison(false); return true; }
    if (a === 'ms-open') { sim.setMssv(true); return true; } if (a === 'ms-close') { sim.setMssv(false); return true; }
    if (a === 'sds2') { sim.tripSDS2('手動'); return true; } if (a === 'rst1') { sim.resetSDS1(); return true; } if (a === 'rst2') { sim.resetSDS2(); return true; }
    if ((m = /^ch(1|2)-([012])$/.exec(a))) { sim.testChannel(+m[1], +m[2]); return true; }
    if (a === 'rod-prev') { sim.selectRod(-1); return true; } if (a === 'rod-next') { sim.selectRod(1); return true; } if (a === 'rod-test') { sim.testRod(); return true; }
    if (a === 'fp-up') { sim.setFeedPumps(sim.feedPumps + 1); return true; } if (a === 'fp-dn') { sim.setFeedPumps(sim.feedPumps - 1); return true; }
    if (a === 'fw-auto') { sim.setFeedAuto(true); return true; } if (a === 'fw-man') { sim.feedAuto = false; return true; }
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
    if (a === 'brk-open') { sim.breaker(false); return true; } if (a === 'brk-close') { sim.avrOk = M.avr; sim.breaker(true); return true; }
    if ((m = /^slot-(save|load)-(\d)$/.exec(a))) { slot(m[1], +m[2]); return true; }
    return null;
  }
  var SLOTKEY = 'pps_candu6_slot_';
  function slot(op, n) {
    var s = S();
    if (op === 'save') {
      var o = {}; Object.keys(s).forEach(function (k) { var v = s[k]; if (typeof v !== 'function' && k !== 'ic' && k !== 'def' && k !== '__ma') o[k] = v; });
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
    penOn[+c.dataset.pen] = c.checked; try { localStorage.setItem('pps-c8-pens', JSON.stringify(penOn)); } catch (x) {}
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
  var TR = {
    c8trN: [P(-8, 1, 'lg', '#b8321f', G('lgN')), P(0, 120, '%', '#27407e', G('nP')), P(0, 2.5, '比', '#2d7a36', G('xe'), 1), P(0, 100, '%', '#8a5a14', G('lzc'))],
    c8trY: [P(-5, 15, '%/s', '#b8321f', G('lr')), P(0, 100, '%', '#27407e', G('s1')), P(0, 100, '%', '#2d7a36', G('s2')), P(0, 100, '%', '#8a5a14', G('pzL'))]
  };

  /* ---------------- 表示 ---------------- */
  function vis(id) { return PPBoard4.seen(id); }   // 1 つのタブに、いくつかの画面の欄が並ぶことがある(js/board4.js)
  function zoneAvg(g, a, b) { var s = 0; for (var j = a; j <= b; j++) s += (1 - (g.lzcZone[j] - g.lzc) * 0.6); return s / (b - a + 1) * g.powerFrac * 100; }
  function render() {
    var drF = window.PPDrive ? PPDrive.fr(M) : {};   // 補機の回転・開きの割合(js/drive.js)
    var sim = S(); if (!sim) return; var g = sim.getState(), f = fc.state;
    var tab = ['nisTab', 'priTab', 'tbTab', 'safTab', 'recTab'].some(vis); if (!tab) return;
    var root = $('views');
    var n = Math.max(g.powerFrac, 1e-12), lgS = clamp(Math.log10(n * 1e6), 0, 6), lgI = clamp(Math.log10(n), -7, 1), rk = g.rhoMk;
    var per = g.period > 0 && g.period < 9999 ? g.period : null, dH = g.decayFrac * 2064, qT = g.qSg.reduce(function (a, b) { return a + b; }, 0);
    var sgAvg = (g.sgLevel[0] + g.sgLevel[1] + g.sgLevel[2] + g.sgLevel[3]) / 4, sgMin = Math.min.apply(null, g.sgLevel), fvA = (g.feedValve[0] + g.feedValve[1] + g.feedValve[2] + g.feedValve[3]) / 4 * 100;
    var NUM = {
      su1: lgS, su2: clamp(lgS - 0.03, 0, 6), icD: lgI, icE: clamp(lgI + 0.02, -7, 1), icF: clamp(lgI - 0.02, -7, 1),
      zp0: zoneAvg(g, 0, 3), zp1: zoneAvg(g, 4, 6), zp2: zoneAvg(g, 7, 10), zp3: zoneAvg(g, 11, 13),
      rDev: rk.device, rXe: rk.xe, rFu: rk.fuel, rCo: rk.cool, rVo: rk.void, rMo: rk.mod, rTot: rk.total, lzc: g.lzc * 100,
      flow: g.flowFrac * 100, tIn: g.tIn, tOut: g.tOut, tCool: g.tCool, tCool2: g.tCool, void: g.void * 100, htP: g.htP, pzL: g.pzrLevel * 100, pzH: g.pzrHeater * 100, pzB: g.pzrBleed * 100,
      tMod: g.tMod, modP: g.modPoison * 100, sds2: g.sds2 * 100, sds1: g.sds1 * 100, rodP: g.rodPos * 100, nP: g.powerFrac * 100, tF: g.tFuel, dH: dH,
      stP: g.steamP, stT: g.steamT, stF: g.steamFlow * 3.6, daL: f.da.level, daP: f.da.press, daLv: f.da.lvValve * 100, fwF: g.feedFlow * 3.6, fwV: fvA, fwTemp: g.feedT,
      cdP: g.csdv * 100, asP: g.asdv * 100, cdF: g.csdvFlow * 3.6,
      vib: M.vib, dexp: M.dexp, brgT: M.brgT, metT: M.metT, vac: g.vacuum, hwL: f.hw.level, cst: (f.cst[0] + f.cst[1]) * 50, dwTank: f.dw.tank * 100, secCond: f.secCond,
      pSet: g.powerSet * 100, sgMin: sgMin
    };
    for (var j = 0; j < 7; j++) NUM['adj' + j] = g.adjBank[j] * 100;
    for (j = 0; j < 4; j++) { NUM['mca' + j] = g.mca[j] * 100; NUM['sgL' + j] = g.sgLevel[j]; NUM['sQ' + j] = g.qSg[j]; }
    var V = {};
    Object.keys(NUM).forEach(function (k) { V[k] = fmt(NUM[k], /^(su|ic)/.test(k) ? 1 : /^(r[A-Z]|htP|stP|daP|daL$|sgL|sgMin|secCond)/.test(k) ? 2 : /^(zp|void|nP)/.test(k) ? 1 : 0); });
    V.dexp = (M.dexp >= 0 ? '+' : '') + fmt(M.dexp, 1); V.vib = fmt(M.vib, 1);
    V.suC = n < 1e-3 ? fmt(n * 1e6) : '------'; V.sur = per ? fmt(26 / per, 2) : '0.00'; V.lr = fmt(g.logRate, 2); V.per = per ? fmt(per) : '∞';
    V.thMW = fmt(g.thermalMW); V.qSgT = fmt(qT); V.pN = g.pumpOn.filter(Boolean).length; V.fpN = g.feedPumps; V.fwT = fmt(g.feedFlow * 3.6);
    V.rpm = fmt(g.rpm); V.rpmRef = fmt(g.rpmRef); V.gvP = fmt(g.gv * 100, 1); V.grid = '60.00';
    V.lubeP = fmt(M.lube.p, 2); V.ehcP = fmt(M.ehc.p, 1); V.glP = fmt(M.gland.p, 2); V.tgRpm = fmt(M.tgRpm, 1); V.cpF = fmt(f.cpFlowTph);
    V.rodN = g.rodSel; V.pol0 = fmt(f.pol[0].cap * 100); V.pol1 = fmt(f.pol[1].cap * 100);
    for (j = 0; j < 14; j++) V['z' + j] = fmt(g.lzcZone[j] * 100);
    for (j = 0; j < 4; j++) {
      var r = g.pumpRpm[j] / 1790;
      V['prpm' + j] = fmt(g.pumpRpm[j]); V['mA' + j] = fmt(g.pumpOn[j] ? 300 + 213 * r * r * r : 0); V['mB' + j] = fmt(30 + 28 * r); V['mS' + j] = fmt(40 + 28 * r);
      V['sL' + j] = fmt(g.sgLevel[j], 2); V['sQ' + j] = fmt(g.qSg[j]); V['sV' + j] = fmt(g.feedValve[j] * 100);
    }
    for (j = 0; j < 3; j++) V['cw' + (j + 1) + 'f'] = fmt(58 * drF['cw' + (j + 1)]);
    var t1 = [g.powerFrac * 100, g.logRate, g.htP, g.htP, g.flowFrac * 100, Math.min.apply(null, g.sgLevel), g.pzrLevel * 100, g.tMod];
    var u1 = ['%', '%/s', 'MPa', 'MPa', '%', 'm', '%', '℃'], d1 = [1, 2, 2, 2, 0, 2, 0, 1];
    SD1.forEach(function (row, k) { V[row[2]] = fmt(t1[k], d1[k]) + ' ' + u1[k]; });
    var t2 = [g.powerFrac * 100, g.logRate, g.htP, g.htP, sgMin], u2 = ['%', '%/s', 'MPa', 'MPa', 'm'], d2 = [1, 2, 2, 2, 2];
    SD2.forEach(function (row, k) { V[row[2]] = fmt(t2[k], d2[k]) + ' ' + u2[k]; });
    PPSHold.nums(sim, V);
    [].forEach.call(root.querySelectorAll('[data-bv]'), function (el) { var k = el.dataset.bv; if (k in V && el.textContent !== String(V[k])) el.textContent = V[k]; });
    [].forEach.call(root.querySelectorAll('[data-bm]'), function (el) { var k = el.dataset.bm; if (k in NUM) PPPut.S(el, 'left', PPPut.P(clamp((NUM[k] - +el.dataset.lo) / (+el.dataset.hi - +el.dataset.lo) * 100, 0, 100))); });
    var O = {
      adjIn: g.adjBank.every(function (v) { return v > 0.99; }), adjOut: g.adjBank.every(function (v) { return v < 0.01; }), mcaIn: g.mca.every(function (v) { return v > 0.99; }), mcaOut: g.mca.every(function (v) { return v < 0.01; }),
      rrsA: g.rrsAuto, rrsM: !g.rrsAuto, modeA: g.mode !== 'normal', modeN: g.mode === 'normal', sbOn: g.setback != null, stbOn: g.stepback,
      pzA: !!sim.htPAuto, pzM: !sim.htPAuto, sdcOn: g.sdcOn, sdcOff: !g.sdcOn, purOn: g.purifyOn, purOff: !g.purifyOn, poiOn: g.poisonOn, msO: g.mssvOpen, msC: !g.mssvOpen, poiOff: !g.poisonOn, gssOn: g.gss, gssS: g.gss || g.gssIn, gssR: !g.gss && !g.gssIn,
      fpUpO: g.feedPumps > 0, fpDnO: g.feedPumps === 0, fwA: !!sim.feedAuto, fwM: !sim.feedAuto,
      s0: g.speedTarget === 0, s900: g.speedTarget > 0 && g.speedTarget < 1800, s1800: g.speedTarget === 1800, a1: g.accel < 2, a3: g.accel >= 2 && g.accel < 4.5, a6: g.accel >= 4.5,
      lubeOn: M.lube.run, lubeOff: !M.lube.run, ehcOn: M.ehc.run, ehcOff: !M.ehc.run, drnO: M.drainOpen, drnC: !M.drainOpen, auxO: M.auxSt, auxC: !M.auxSt,
      glOn: M.gland.run, glOff: !M.gland.run, tgOn: M.tgear, tgOff: !M.tgear, tgTr: g.tgTripped, avrOn: M.avr, avrOff: !M.avr, brkOn: g.brk, brkOff: !g.brk,
      vpOn: f.cond.vp, vpOff: !f.cond.vp, vbO: !!f.cond.vbOpen, vbC: !f.cond.vbOpen, pol0u: f.pol[0].use, pol0r: f.pol[0].regen > 0, pol1u: f.pol[1].use, pol1r: f.pol[1].regen > 0,
      dwOn: f.dw.run, dwOff: !f.dw.run && !(f.dw.regen > 0), dwRg: f.dw.regen > 0, mu1On: f.mu[0].run, mu1Off: !f.mu[0].run, mu2On: f.mu[1].run, mu2Off: !f.mu[1].run,
      s1On: g.sds1Tripped, s1Rdy: !g.sds1Tripped, s2On: g.sds2Tripped, s2Rdy: !g.sds2Tripped,
      a0L: g.powerFrac > 1.1, a1L: g.logRate > 5, a2L: g.htP > 10.3, a3L: g.htP < 9.2 && g.tCool > 200, a4L: g.flowFrac < 0.8 && g.powerFrac > 0.1, a5L: sgMin < -0.6, a6L: g.pzrLevel < 0.15, a7L: g.tMod > 80,
      b0L: g.powerFrac > 1.1, b1L: g.logRate > 8, b2L: g.htP > 10.5, b3L: g.htP < 8 && g.tCool > 200, b4L: sgMin < -1.0
    };
    // 停止系を作動させた信号だけを、復帰するまで点けておく (ほかの信号は、今その値を超えている時だけ点く)
    var cause = function (rows, why) { if (why) rows.forEach(function (row) { if (why.indexOf(row[0].replace(' (ROP)', '')) === 0) O[row[2] + 'L'] = true; }); };
    cause(SD1, g.sds1Cause); cause(SD2, g.sds2Cause);
    for (j = 0; j < 3; j++) { O['ct1' + j] = g.chTest1 === j; O['ct2' + j] = g.chTest2 === j; O['cl1' + j] = g.ch1[j]; O['cl2' + j] = g.ch2[j]; } O.rodT = !g.sds1Tripped && g.rodPos > g.sds1;
    for (j = 0; j < 4; j++) { O['pon' + j] = g.pumpOn[j]; O['poff' + j] = !g.pumpOn[j]; }
    for (j = 0; j < 3; j++) { O['cw' + (j + 1) + 'On'] = f.cond.cw[j].run; O['cw' + (j + 1) + 'Off'] = !f.cond.cw[j].run; O['cp' + (j + 1) + 'On'] = f.cp[j].run; O['cp' + (j + 1) + 'Off'] = !f.cp[j].run; }
    PPPrLamps.set(O, [100.3, 100, 99.7].map(function (k) { return g.powerFrac * k; }), 104 * sim._nMax(), 122, g.sds1Tripped || g.sds2Tripped, /過出力/.test((sim.sds1Tripped && sim.sds1Cause || '') + (sim.sds2Tripped && sim.sds2Cause || '')));   // 104 % = セットバック(熱出力で較正)、122 % = SDS1
    Object.assign(O, { anA1: g.sds1Tripped, anA2: g.sds2Tripped, anA3: O.a0L, anA4: O.a1L, anA5: O.a2L, anA6: O.a3L, anA7: O.a4L, anA8: O.a5L, anA9: O.a6L, anAA: g.stepback, anAB: g.setback != null, anAC: g.sdcOn });
    [].forEach.call(root.querySelectorAll('.anng:not([data-fill])'), function (gd) {   // 最後の段の端数だけ予備窓で埋める (空の段は作らない)
      gd.dataset.fill = '1'; var n = gd.children.length;
      while (n % 4) { var sp = document.createElement('span'); sp.className = 'spare'; gd.appendChild(sp); n++; }
    });
    var BL = { gssS: g.gssIn, gssR: !g.gss && sim._gssTo != null };
    PPSHold.lamps(sim, O);
    [].forEach.call(root.querySelectorAll('[data-bo]'), function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); if (k in BL) el.classList.toggle('blink', !!BL[k]); });
    if (vis('tbTab') && window.PPDial) {
      PPDial.set('c8dHz', g.brk ? 60 : g.rpm / 30); PPDial.set('c8dKv', M.avr && g.rpm > 1700 ? 24 : 0); PPDial.set('c8dMW', g.elecMW);
      var nd = $('c8syncN'); if (nd) nd.setAttribute('transform', 'rotate(' + (g.brk ? 0 : M.phase).toFixed(1) + ' 50 50)');
    }
    if (vis('recTab')) {
      PPFix.draw(S()); var ev = $('c8ev'); if (ev) PPPut.H(ev, g.events.slice().reverse().map(function (e) { return window.candu6Hms(e.t) + ' ' + e.msg; }).join('<br>') + (msg ? '<br>' + msg : ''));
      TR.c8trR = PENS.filter(function (p, k) { return penOn[k]; }).map(function (p) { return P(p[2], p[3], p[1], p[4], G(p[5]), /^(MPa|比|m|lg|mm\/s|%\/s)$/.test(p[1]) ? 1 : 0); });
    }
    [].forEach.call(root.querySelectorAll('canvas'), function (cv) { if (TR[cv.id]) drawTrend(cv, TR[cv.id]); });
  }

  var lastSimT = null, auxSim = null;
  function syncAux(sim) { if (sim !== auxSim) { if (auxSim) { resetAux(sim); hist.length = 0; lastSimT = sim.t; } auxSim = sim; feedEngine(sim); } }   // 初期条件を選び直した時
  var aux = window.__candu6Bop = window.PPBopCommon.mpAux(M, fc, step, function () { syncAux(S()); });   // マルチプレイ (js/mp-plant.js) が補機の状態を送る
  setInterval(function () {
    var sim = S(); if (!sim) return; var g = sim.getState();
    syncAux(sim);
    var dt = lastSimT == null ? 0 : clamp(g.t - lastSimT, 0, 30); lastSimT = g.t;
    if (dt > 0) aux.step(dt);
    if (!hist.length || g.t - hist[hist.length - 1].t >= 1 || g.t < hist[hist.length - 1].t) {
      if (hist.length && g.t < hist[hist.length - 1].t) hist = [];
      hist.push({ t: g.t, nP: g.powerFrac * 100, lgN: Math.log10(Math.max(g.powerFrac, 1e-10)), xe: g.xeRel, lzc: g.lzc * 100, tOut: g.tOut, tIn: g.tIn, htP: g.htP, pzL: g.pzrLevel * 100,
        flow: g.flowFrac * 100, sgL: (g.sgLevel[0] + g.sgLevel[1] + g.sgLevel[2] + g.sgLevel[3]) / 4, stP: g.steamP, fw: g.feedFlow * 3.6, daL: fc.state.da.level,
        rpm: g.rpm, vac: g.vacuum, vib: M.vib, mw: g.elecMW, dH: g.decayFrac * 2064, lr: g.logRate, s1: g.sds1 * 100, s2: g.sds2 * 100 });
      if (hist.length > SPAN + 10) hist.shift();
    }
    render();
  }, 250);
  // タブを開いたらすぐ中身を書く(次の 0.25 秒を待つと、空の表示が一瞬見え、窓の数字の位置合わせ js/bezel.js も空のまま測ってずれる)
  document.addEventListener('click', function () { setTimeout(function () { if (S()) render(); }, 0); }, true);
  window.__c8bop = { fc: fc, M: M, act: act };
})();
