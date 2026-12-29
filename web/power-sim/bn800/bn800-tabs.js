/* 4号機 BN-800 サブタブ (核計装・炉心 / 1次・2次 Na系 / タービン・復水器 / 安全系・Na補機 / 記録・保守) を 2号機 PWR と同じ密度の盤にする。
 * 盤部品は 2号機と同じ: 銘板 (.pttl .mp + .tagplate)・目盛付き帯指示計 (.strip .bar[data-range], edgemeter.js)・
 * 銘板付き 40×40 照光押ボタン (.pps-cells)・7セグ窓 (.dig)・丸計器 (PPDial)・同期検定器・調節計 (PPSMA)・多軸目盛付き記録計。
 * 復水・純水・脱気器・循環水は全号機共通の PPBopCommon.createFeedCond を BN-800 の蒸気・給水流量で動かす。
 * Na 系 (コールドトラップ・カバーガス Ar・Na ドレン・予熱ヒータ) とタービン補機はこのファイルのモデル。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.bn800Sim(); };
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, t, dt, tau) { return v + (t - v) * (1 - Math.exp(-dt / tau)); }
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  var icId = (new URLSearchParams(location.search).get('ic')) || 'rated';
  var cold = icId === 'cold';
  var RATED_TPH = 876 * 3.6;

  /* ---------------- モデル ---------------- */
  var fc = window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, cold: cold, daRatedP: 0.69 });
  function initM(cold) { return {
    ct: [{ on: !cold, o2: 3, flow: 0 }, { on: !cold, o2: 3, flow: 0 }, { on: !cold, o2: 3, flow: 0 }, { on: !cold, o2: 3, flow: 0 }],   // 0: 1次, 1–3: 2次ループ
    heat: { pri: true, sec: true },
    drain: { tank: 12, sec: [8, 8, 8] },
    lube: { run: !cold, p: cold ? 0 : 0.15 }, ehc: { run: !cold, p: cold ? 0 : 11.0 },
    drainOpen: cold, auxSt: !cold, gland: { run: !cold, p: cold ? 0 : 0.03 },
    tgear: cold, tgRpm: 0, avr: !cold,
    vib: cold ? 0.4 : 1.2, dexp: cold ? 0 : 0.4, brgT: cold ? 25 : 64, metT: cold ? 30 : 470, phase: 0
  }; }
  var M = initM(cold);
  Object.defineProperty(M, 'fc', { get: function () { return fc.state; } });
  if (window.PPDrive) PPDrive.wrap(M);
  // 初期条件を選び直した時は、補機も新しい計算の状態に合わせて初めの状態に戻す
  function resetAux(sim) { cold = !!(sim.ic && sim.ic.id === 'cold'); Object.assign(M, initM(cold)); if (window.PPDrive) PPDrive.reset(M); fc.restore(window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, cold: cold, daRatedP: 0.69 }).serialize()); }
  var msg = '';
  function note(t) { msg = t; var el = $('b7note'); if (el) el.textContent = t; }

  var cwSim = null, cwLast = false;
  function step(dt) {
    var sim = S(), g = sim.getState();
    var stTph = g.steamFlow * 3.6, fwTph = g.feedFlow * 3.6;
    // 循環水ポンプの台数 → エンジンの循環水 (0 台で停止)
    var cwN = fc.state.cond.cw.filter(function (c) { return c.run; }).length;
    if ((cwN > 0) !== !!sim.cwOn) {
      // 主操作盤の 循環水 入/切 や母線の電圧低下で変わった時はポンプ側を合わせ、復水器の盤のポンプで変わった時はエンジン側を合わせる
      if (sim === cwSim && !!sim.cwOn !== cwLast) fc.state.cond.cw.forEach(function (c) { c.run = !!sim.cwOn; });
      else sim.setCW(cwN > 0);
    }
    cwSim = sim; cwLast = !!sim.cwOn;
    sim.cwRun = sim.cwOn ? fc.state.cond.cw.map(function (c) { return !!c.run; }) : null;
    var drv = window.PPDrive ? PPDrive.begin(M, PPDrive.DEV.m710) : null;   // 起動・開閉の途中の補機(js/drive.js)
    if (S().pvPos) fc.state.cond.vbOpen = S().pvPos('vb') > 0.1;
    var r = fc.step(dt, { sim: sim, cwGuard: true, steamFlowTph: Math.max(0, stTph - (S().drnFlow || 0) * 3.6), feedFlowTph: fwTph, auxSt: M.auxSt, bypassFlowTph: 0 });
    // Na 純化 (コールドトラップ): 運転で O2 は 1 ppm へ、止めると上がる。閉塞温度は O2 から
    M.ct.forEach(function (c, i) {
      c.flow = (i === 0 ? 14 : 9) * (window.PPDrive ? PPDrive.f(c, 'on') : +!!c.on);
      c.o2 = clamp(relax(c.o2, c.on ? 1.0 : 12, dt, c.on ? 900 : 4000), 0.5, 20);
    });
    // タービン補機
    M.lube.p = relax(M.lube.p, M.lube.run ? 0.15 : 0, dt, 4);
    M.ehc.p = relax(M.ehc.p, M.ehc.run ? 11.0 : 0, dt, 6);
    M.gland.p = relax(M.gland.p, M.gland.run && M.auxSt ? 0.03 : 0, dt, 8);
    if (g.rpm < 10) M.tgRpm = M.tgear && M.lube.run ? Math.min(4, M.tgRpm + 0.1 * dt) : Math.max(0, M.tgRpm - 0.07 * dt);
    else M.tgRpm = 0;
    var rpm = Math.max(g.rpm, M.tgRpm), lf = clamp(g.elecMW / 880, 0, 1.1);
    M.vib = relax(M.vib, 0.4 + rpm / 3000 * 0.8 + (M.lube.p < 0.08 && rpm > 50 ? 6 : 0) + (Math.abs(rpm - 1700) < 150 ? 1.6 : 0), dt, 5);
    M.brgT = relax(M.brgT, 25 + rpm / 3000 * 39 + (M.lube.p < 0.08 && rpm > 50 ? 80 : 0), dt, 60);
    M.metT = relax(M.metT, g.rpm > 100 || g.steamFlow > 50 ? 200 + 270 * clamp(g.steamFlow / 876, 0, 1) : 30, dt, 900);
    M.dexp = relax(M.dexp, (M.metT - 30) / 440 * 0.6 - (M.gland.p < 0.01 && g.vacuum > 50 ? 1.2 : 0), dt, 300);
    M.phase = (M.phase + (g.brk ? 0 : (g.rpm / 3000 * 50 - 50) * 360 * dt)) % 360;
    if (window.PPDrive) PPDrive.end(M, PPDrive.DEV.m710, drv, dt);
    return r;
  }

  /* ---------------- 盤の部品 ---------------- */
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

  function MOT(t, tag, nm, k, drain) {
    var h = '<div class="panel fix">' + ttl(t, tag) + '<div class="lp3"><span></span>';
    for (var j = 1; j <= 3; j++) h += '<span class="lh">' + nm + '-' + j + '</span>';
    [['A', 'A', '電動機 電流'], ['B', '℃', '軸受 温度']].concat(drain ? [['D', '%', 'Na ドレン槽']] : []).forEach(function (r) {
      h += '<span class="lab">' + r[2] + '</span>';
      for (var j = 0; j < 3; j++) h += '<span class="dig"><span data-bv="' + k + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
    });
    return h + '</div></div>';
  }

  /* ---- 1次系・IHX ---- */
  var pri = '<div class="b7v"><div class="vgrid g3p">';
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次主循環ポンプ ГЦН-1', '31-01', '<span class="nrun"><span class="lab">運転</span><span class="dig" data-cells="2"><span data-bv="p1N">3</span><span class="unit">台</span></span></span>') +
    strip('31-02', '1 次 Na 流量', 'priF', 0, 120, '%', rzL(25)) + '<div class="pps-cells winb c3">';
  for (var i = 0; i < 3; i++) pri += cell('ГЦН-1-' + (i + 1), 'p1-start-' + i, '起動', 'p1on' + i, 'p1-stop-' + i, '停止', 'p1off' + i, 'p1rpm' + i, 'rpm', 1);
  pri += '</div><div class="pps-cells winb c3" style="margin-top:3px">';
  for (i = 0; i < 3; i++) pri += cell('ポニー ' + (i + 1), 'pony-on-' + i, '入', 'pnon' + i, 'pony-off-' + i, '切', 'pnoff' + i);
  pri += '</div><div class="marow3" style="margin-top:4px"><div class="ma" data-ma="b7s1_0"></div><div class="ma" data-ma="b7s1_1"></div><div class="ma" data-ma="b7s1_2"></div></div></div>';
  pri += '<div class="panel grow">' + ttl('原子炉容器 Na', '31-11') +
    strip('31-12', '炉入口 Na', 'tIn', 250, 450, '℃', rzH(80)) + strip('31-13', '炉出口 Na', 'tOut', 300, 650, '℃', rzH(83)) +
    strip('31-14', '炉心出口 最高', 'tCore', 300, 700, '℃', rzH(80)) + strip('31-15', 'Na 液位', 'naL', -400, 400, 'mm', rzL(12) + rzH(88)) +
    strip('31-16', 'カバーガス 圧力', 'cgP', 0, 100, 'kPa', rzH(80)) + '</div>' +
    '<div class="panel fix">' + ttl('炉心', '31-17') + strip('31-18', '中性子出力', 'nP', 0, 120, '%', rzH(92)) + strip('31-19', '燃料 平均温度', 'tF', 0, 2500, '℃', rzH(88)) +
    strip('31-20', '崩壊熱', 'dH', 0, 150, 'MW') + '</div></div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次 Na 純化', '31-21') +
    strip('31-22', '酸素 濃度', 'o2p', 0, 20, 'ppm', rzH(50)) + strip('31-23', '閉塞温度', 'ptp', 100, 250, '℃', rzH(73)) +
    '<div class="pps-cells winb">' + cell('コールドトラップ', 'ct-on-0', '運転', 'cton0', 'ct-off-0', '停止', 'ctoff0', 'ctf0', 't/h', 1) + '</div></div>';
  pri += '<div class="panel fix">' + ttl('カバーガス Ar・Na ドレン・予熱', '31-31') + strip('31-32', 'Ar 圧力', 'cgP2', 0, 100, 'kPa', rzH(80)) +
    '<div class="pps-cells winb">' + vcell('Ar 補給弁', 'ar-sup-open', 'arsO', 'ar-sup-close', 'arsC') + vcell('Ar 放出弁', 'ar-vent-open', 'arvO', 'ar-vent-close', 'arvC') + '</div>' + strip('31-42', 'Na ドレン槽', 'drT', 0, 100, '%', rzH(90)) +
    '<div class="pps-cells winb">' + cell('1 次 予熱', 'heat-pri-on', '入', 'hpOn', 'heat-pri-off', '切', 'hpOff', 'heatT', '℃') + '</div></div>';
  pri += '<div class="panel grow">' + ttl('崩壊熱除去 AHX', '33-01') + '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells winb">' +
    cell('AHX-1', 'ahx-on-0', '起動', 'ahxon0', 'ahx-off-0', '停止', 'ahxoff0', 'ahxD0', '%', 1).replace('<div', '<div data-u="5"') + cell('AHX-2', 'ahx-on-1', '起動', 'ahxon1', 'ahx-off-1', '停止', 'ahxoff1', 'ahxD1', '%', 1).replace('<div', '<div data-u="5"') +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="b7ahx0"></div><div class="ma" data-ma="b7ahx1"></div></div></div></div>' + MOT('ГЦН-1 電動機', '31-61', 'ГЦН-1', 'm1') + '</div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次系 模式図', '31-50') + '<div class="tsmimic" id="b7mp"></div></div>' + '</div>';
  pri += '</div></div>';

  /* ---- 2次系・SG ---- */
  var sg = '<div class="b7v"><div class="vgrid g3p">';
  sg += '<div class="col"><div class="panel fix">' + ttl('2 次主循環ポンプ ГЦН-2', '32-01', '<span class="nrun"><span class="lab">運転</span><span class="dig" data-cells="2"><span data-bv="p2N">3</span><span class="unit">台</span></span></span>') + '<div class="pps-cells winb c3">';
  for (i = 0; i < 3; i++) sg += cell('ГЦН-2-' + (i + 1), 'p2-start-' + i, '起動', 'p2on' + i, 'p2-stop-' + i, '停止', 'p2off' + i, 'p2rpm' + i, 'rpm', 1);
  sg += '</div><div class="marow3" style="margin-top:4px"><div class="ma" data-ma="b7s2_0"></div><div class="ma" data-ma="b7s2_1"></div><div class="ma" data-ma="b7s2_2"></div></div></div>';
  sg += '<div class="panel grow">' + ttl('2 次 Na ループ温度', '32-11') + '<div class="lp3" data-cells="3"><span></span><span class="lh">ループ 1</span><span class="lh">ループ 2</span><span class="lh">ループ 3</span>';
  [['sH', '℃', 'IHX 出口'], ['sC', '℃', 'SG 出口'], ['qL', 'MW', 'IHX 伝熱'], ['qS', 'MW', 'SG 伝熱'], ['sw', '%', 'SG 水保有量'], ['h2', 'ppm', 'SG 水素計']].forEach(function (r) {
    sg += '<span class="lab">' + r[2] + '</span>';
    for (var j = 0; j < 3; j++) sg += '<span class="dig"><span data-bv="' + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
  });
  var mot2 = MOT('ГЦН-2 電動機・ドレン', '32-61', 'ГЦН-2', 'm2', 1), dcells = '<div class="pps-cells winb" style="margin-top:4px">';
  for (i = 0; i < 3; i++) dcells += cell('ループ ' + (i + 1) + ' Na', 'sec-drain-' + i, 'ドレン', 'sdr' + i, 'sec-fill-' + i, '充填', 'sfl' + i);
  sg += '</div></div>' + mot2.replace(/<\/div><\/div>$/, '</div>' + dcells + '</div></div>') + '</div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('2 次 Na 純化・予熱', '32-21') + strip('32-22', '酸素 濃度 (最大)', 'o2s', 0, 20, 'ppm', rzH(50)) + '<div class="pps-cells winb">';
  for (i = 1; i <= 3; i++) sg += cell('トラップ ' + i, 'ct-on-' + i, '運転', 'cton' + i, 'ct-off-' + i, '停止', 'ctoff' + i, 'ctf' + i, 't/h', 1);
  sg += cell('2 次 予熱', 'heat-sec-on', '入', 'hsOn', 'heat-sec-off', '切', 'hsOff') + '</div></div>';
  sg += '<div class="panel fix">' + ttl('脱気器', '36-01') + strip('36-02', '水位', 'daL', 0, 3.2, 'm', rzL(16) + rzH(90)) + strip('36-03', '圧力', 'daP', 0, 1, 'MPa', rzL(20)) + strip('36-04', '水位調整弁', 'daLv', 0, 100, '%') + '</div>';
  sg += '<div class="panel grow">' + ttl('主給水', '37-01', '<span class="nrun"><span class="lab">運転</span><span class="dig" data-cells="2"><span data-bv="fpN">3</span><span class="unit">台</span></span></span>') +
    '<div class="pps-cells winb">' + [1, 2, 3].map(function (k) { return cell('給水ポンプ ' + k, 'fwp-on-' + k, '起動', 'fwp1' + k, 'fwp-off-' + k, '停止', 'fwp0' + k, null, null, 1); }).join('') + '</div>' +
    strip('37-05', '給水 流量', 'fwF', 0, 3600, 't/h') + strip('37-06', '給水調節弁', 'fwV', 0, 100, '%') + strip('37-02', '給水 温度', 'fwTemp', 0, 300, '℃') + strip('37-03', '主蒸気 圧力', 'stP', 0, 18, 'MPa', rzH(85)) + strip('37-04', '主蒸気 温度', 'stT', 0, 550, '℃', rzH(93)) +
    '<div class="sgiso-wrap"><div class="ma" data-ma="b7fw"></div><div class="pps-cells winb">';
  for (i = 0; i < 3; i++) sg += cell('SG-' + (i + 1) + ' 隔離', 'sg-iso-' + i, '隔離', 'sgiso' + i, 'sg-noop-' + i, '通常', 'sgok' + i);   // 給水・蒸気の隔離。左の列に置くと一番下のドレンのボタンが画面の外に出る
  sg += '</div></div></div></div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('2 次系 模式図', '32-40') + '<div class="tsmimic" id="b7ms"></div></div>' + '</div>';
  sg += '</div></div>';

  var HWCP = '<div class="panel fix">' + ttl('ホットウェル・復水ポンプ', '56-01', '<span class="dig" style="margin-left:auto;width:92px;height:20px"><span data-bv="cpF">0</span><span class="unit">t/h</span></span>') + strip('56-02', 'ホットウェル', 'hwL', -400, 400, 'mm', rzL(15) + rzH(85)) + '<div class="pps-cells winb c3">';
  for (i = 1; i <= 3; i++) HWCP += cell('CP-' + i, 'cp-start-' + i, '起動', 'cp' + i + 'On', 'cp-stop-' + i, '停止', 'cp' + i + 'Off', null, null, 1);
  HWCP += '</div></div>';
  var POL = '<div class="panel grow">' + ttl('復水脱塩・純水', '56-11') + strip('56-12', '復水貯蔵 CST', 'cst', 0, 100, '%', rzL(20)) + strip('56-13', '純水タンク', 'dwTank', 0, 100, '%', rzL(20)) +
    strip('56-14', '復水 導電率', 'secCond', 0, 2, 'µS', rzH(25)) + '<div class="pps-cells winb">' +
    cell('脱塩器 A', 'pol-0-use', '使用', 'pol0u', 'pol-0-regen', '再生', 'pol0r', 'pol0', '%') + cell('脱塩器 B', 'pol-1-use', '使用', 'pol1u', 'pol-1-regen', '再生', 'pol1r', 'pol1', '%') +
    '<div><span class="lab">純水製造</span><button data-bact="dw-start" data-lens="gn" data-bo="dwOn">起動</button><button data-bact="dw-stop" data-lens="rd" data-bo="dwOff">停止</button><button data-bact="dw-regen" data-bo="dwRg">再生</button></div>' +
    cell('補給 1', 'mu-start-1', '起動', 'mu1On', 'mu-stop-1', '停止', 'mu1Off', null, null, 1) + cell('補給 2', 'mu-start-2', '起動', 'mu2On', 'mu-stop-2', '停止', 'mu2Off', null, null, 1) + '</div></div>';
  /* ---- タービン・復水器 ---- */
  var tb = '<div class="b7v"><div class="vgrid g3c">';
  tb += '<div class="col"><div class="panel fix">' + ttl('タービン補機', '52-01') + '<div class="pps-cells winb">' +
    cell('潤滑油', 'lube-start', '起動', 'lubeOn', 'lube-stop', '停止', 'lubeOff', 'lubeP', 'MPa', 1) +
    cell('EHC 制御油', 'ehc-start', '起動', 'ehcOn', 'ehc-stop', '停止', 'ehcOff', 'ehcP', 'MPa', 1) +
    cell('ドレン', 'tdrain-open', '開', 'drnO', 'tdrain-close', '閉', 'drnC') +
    cell('補助蒸気', 'auxst-open', '開', 'auxO', 'auxst-close', '閉', 'auxC') +
    cell('グランド蒸気', 'gland-start', '起動', 'glOn', 'gland-stop', '停止', 'glOff', 'glP', 'MPa', 1) +
    cell('ターニング', 'tgear-on', '入', 'tgOn', 'tgear-off', '切', 'tgOff', 'tgRpm', 'rpm') + '</div></div>';
  tb += '<div class="panel fix">' + ttl('振動・伸び差', '52-21') + '<div class="tsmimic"></div>' +
    strip('52-22', '振動', 'vib', 0, 10, 'mm/s', rzH(71)) + strip('52-23', '伸び差', 'dexp', -4, 4, 'mm', rzL(13) + rzH(87)) +
    strip('52-24', '軸受温度', 'brgT', 0, 120, '℃', rzH(75)) + strip('52-25', '車室温度', 'metT', 0, 600, '℃') + '</div>' + HWCP + '</div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('昇速制御 (3000 rpm)', '53-01') +
    '<div class="kv4"><span class="lab">回転数</span><span class="dig big"><span data-bv="rpm">0</span><span class="unit">rpm</span></span><span class="lab">負荷設定</span><span class="dig w104"><span data-bv="ldSet">0</span><span class="unit">MW</span></span></div>' +
    '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells">' +
    '<div><span class="lab">保持回転数</span><span class="brow b3"><button data-bact="hold-1000" data-bo="h1000">1000</button><button data-bact="hold-2000" data-bo="h2000">2000</button><button data-bact="hold-3000" data-bo="h3000">3000</button></span></div>' +
    '<div><span class="lab">昇速率</span><span class="brow b3"><button data-bact="rate-1" data-bo="r1">遅</button><button data-bact="rate-2" data-bo="r2">中</button><button data-bact="rate-3" data-bo="r3">速</button></span></div>' +
    '<div><span class="lab">БРУ-К</span><span class="brow b2"><button data-bact="by-auto" data-bo="byA">自動</button><button data-bact="by-man" data-bo="byM">手動</button></span></div>' +
    '<div><span class="lab">タービン</span><span class="brow b2"><button id="b7tgTrip2" data-bact="tg-trip" data-lens="rd" data-bo="tgTr">TG 停止</button><button data-bact="tg-reset">TG 復帰</button></span></div>' +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="b7tv"></div><div class="ma" data-ma="b7ld"></div></div></div></div>';
  tb += '<div class="panel grow">' + ttl('発電機', '54-01') + '<div class="gdials"><div><svg viewBox="0 0 100 100" id="b7dHz"></svg><span class="lab">周波数</span></div>' +
    '<div><svg viewBox="0 0 100 100" id="b7dKv"></svg><span class="lab">電圧</span></div><div><svg viewBox="0 0 100 100" id="b7dMW"></svg><span class="lab">電力</span></div></div>' +
    '<div class="genlow"><div class="syncwrap"><svg viewBox="0 0 100 100" id="b7sync"></svg><div class="lab" style="text-align:center">同期検定器</div></div><div class="gsw"><div class="kvc">' +
    '<div class="kv"><span class="lab">系統</span><span class="dig w104"><span data-bv="grid">50.00</span><span class="unit">Hz</span></span></div>' +
    '<div class="kv"><span class="lab">水素圧</span><span class="dig w104"><span data-bv="h2P">0.40</span><span class="unit">MPa</span></span></div></div>' +
    '<div class="gsw-row"><div class="pps-cells"><div><span class="lab">励磁 AVR</span><button data-bact="avr-on" data-bo="avrOn">入</button><button data-bact="avr-off" data-bo="avrOff">切</button></div>' +
    '<div><span class="lab">遮断器</span><span class="brow b2"><button data-bact="brk-open" data-bo="brkOff">開放</button><button data-bact="brk-close" data-bo="brkOn">投入</button></span></div></div></div></div></div></div>' +
    '<div class="panel fix">' + ttl('主蒸気・БРУ-К', '55-11') + strip('55-12', '主蒸気 圧力', 'stP', 0, 18, 'MPa', rzH(85)) + strip('55-13', 'БРУ-К 開度', 'byP', 0, 100, '%') +
    strip('55-14', 'БРУ-К 流量', 'byF', 0, 2000, 't/h') + '</div></div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('復水器', '55-01') + strip('55-02', '復水器真空', 'vac', 0, 100, 'kPa', rzL(60)) + '<div class="pps-cells winb">';
  for (i = 1; i <= 3; i++) tb += cell('循環水 ' + i, 'cw-start-' + i, '起動', 'cw' + i + 'On', 'cw-stop-' + i, '停止', 'cw' + i + 'Off', 'cw' + i + 'f', 'km³/h', 1);
  tb += cell('空気抽出器', 'vp-start', '起動', 'vpOn', 'vp-stop', '停止', 'vpOff', null, null, 1) + vcell('真空破壊弁', 'vb-open', 'vbO', 'vb-close', 'vbC') + '</div></div>';
  tb += POL;
  tb += '</div>';
  tb += '</div></div>';

  /* ---- 核計装・炉心 ---- */
  function ann(tag, it) {
    return '<div class="panel grow">' + ttl('警報窓', tag) + '<div class="anng">' + it.map(function (a) { return '<span data-bo="' + a[1] + '"' + (/АЗ 作動|スクラム|SDS. 作動|トリップ|RSS 作動|^ПЗ|УПЗ/.test(a[0]) ? ' class="rd"' : '') + '>' + a[0].replace(/ (?![A-Za-z0-9(])|(?<![A-Za-z0-9)]) /g, '') + '</span>'; }).join('') + '</div></div>';
  }
  function ind(t, bo, lens) { return '<span class="ind sq" data-lens="' + (lens || 'am') + '" data-bo="' + bo + '">' + t + '</span>'; }
  function kv(lab, k, unit) { return '<span class="lab">' + lab + '</span><span class="dig"><span data-bv="' + k + '">0</span>' + (unit ? '<span class="unit">' + unit + '</span>' : '') + '</span>'; }
  var nis = '<div class="b7v"><div class="vgrid g3c">';
  nis += '<div class="col"><div class="panel fix">' + ttl('起動領域 SR', '13-01') + strip('13-02', 'SR-1 計数率', 'sr1', 0, 6, 'lg cps', rzH(83)) + strip('13-03', 'SR-2 計数率', 'sr2', 0, 6, 'lg cps', rzH(83)) +
    '<div class="fz">' + kv('SR 計数', 'srC', 'cps') + kv('起動率', 'sur', 'dpm') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('中間領域 IR', '13-11') + strip('13-12', 'IR-1 電流', 'ir1', -11, -3, 'lg A', rzH(88)) + strip('13-13', 'IR-2 電流', 'ir2', -11, -3, 'lg A', rzH(88)) +
    '<div class="fz">' + kv('周期', 'per', 's') + '</div></div>';
  nis += '<div class="panel grow">' + ttl('出力領域 PR', '13-21');
  for (i = 1; i <= 4; i++) nis += strip('13-2' + (i + 1), 'PR-' + i + ' 出力', 'pr' + i, 0, 125, '%', rzH(86));
  nis += '<div class="fz">' + kv('熱出力', 'thMW', 'MW') + kv('崩壊熱', 'dH2', 'MW') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('炉心 温度・流量', '13-61') + strip('13-62', '燃料 平均温度', 'tF', 0, 2500, '℃', rzH(88)) + strip('13-63', '炉心出口 最高', 'tCore', 300, 700, '℃', rzH(80)) +
    strip('13-64', '炉出口 Na', 'tOut', 300, 650, '℃', rzH(83)) + strip('13-65', '1 次 Na 流量', 'priF', 0, 120, '%', rzL(25)) + strip('13-66', '出力 / 流量 比', 'pfr', 0, 150, '%', rzH(80)) + strip('13-67', '炉入口 Na', 'tIn', 250, 450, '℃', rzH(80)) + strip('13-68', '崩壊熱', 'dH', 0, 150, 'MW') + '</div></div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('反応度 内訳 (初期状態から)', '13-41') + strip('13-42', '制御棒', 'rRod', -2000, 2000, 'pcm') + strip('13-43', 'ドップラ', 'rDop', -2000, 2000, 'pcm') +
    strip('13-44', 'Na 密度', 'rNa', -2000, 2000, 'pcm') + strip('13-45', '軸方向膨張', 'rAx', -2000, 2000, 'pcm') + strip('13-46', '径方向膨張', 'rRad', -2000, 2000, 'pcm') + strip('13-47', '合計', 'rTot', -500, 500, 'pcm') + '</div>';
  nis += '<div class="panel fix">' + ttl('制御棒 位置', '13-51') + strip('13-52', 'КС 挿入', 'ksP', 0, 100, '%') + strip('13-53', 'РС 挿入', 'rsP', 0, 100, '%') +
    strip('13-54', 'АЗ 挿入', 'azP', 0, 100, '%') + strip('13-55', '浮遊棒 挿入', 'pazP', 0, 100, '%') + '</div>';
  nis += ann('13-48', [['出力 高', 'anN1'], ['周期 短', 'anN2'], ['炉出口 Na 温度 高', 'anN3'], ['1 次 Na 流量 低', 'anN4'], ['1 次 ポンプ 停止', 'anN5'], ['Na 液位 低', 'anN6'], ['SG 水漏洩 (H2)', 'anN7'], ['浮遊棒 作動', 'anN8'], ['АЗ 作動', 'anN9'], ['制御棒 手動', 'anNA'], ['出力 抑制', 'anNB'], ['引抜阻止', 'anNC']]) + '<div class="cntrow" style="display:flex;gap:8px">' + PPSHold.panel('flex:1;min-width:0') + '</div></div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('運転許可・引抜阻止', '13-71') + '<div class="pps-cells">' +
    '<div><span class="lab">КС 引抜</span><span class="grow">' + ind('出力 105%', 'blkP') + ind('周期 短', 'blkT') + ind('АЗ 作動', 'blkA') + '</span></div>' +
    '<div><span class="lab">АРМ (РС)</span><span class="grow">' + ind('投入 許可', 'armOk', 'gn') + ind('自動', 'armA', 'wh') + '</span></div>' +
    '<div data-u="3"><span class="lab">出力降下</span><span class="grow">' + ind('АП 作動', 'apOn') + '</span></div></div></div>';
  nis += rec('b7trN', '13-81', [['中性子束 (lg)', '#b8321f'], ['中性子出力', '#27407e'], ['周期', '#2d7a36'], ['燃料 温度', '#8a5a14']], PPPrLamps.html(['PR-1', 'PR-2', 'PR-3', 'PR-4'])) + '</div>';
  nis += '</div></div>';

  /* ---- 安全系・保護 ---- */
  var AZR = [['中性子束高高', '110 %', 'z0'], ['原子炉ペリオド短', '10 s', 'z1'], ['原子炉出口ナトリウム温度高高', '575 ℃', 'z2'], ['出力流量比高', '流量 < 出力の 60%', 'z3'],
    ['1次主循環ポンプ2台停止', '運転 < 2 台', 'z4'], ['原子炉ナトリウム液位低低', '−300 mm', 'z5'], ['蒸気発生器水素濃度高高', '1.5 ppm', 'z6'], ['水力浮遊棒落下', '1 次 流量 < 50%', 'z7']];
  var saf = '<div class="b7v"><div class="vgrid g3c">';
  saf += '<div class="col"><div class="panel fix">' + ttl('АЗ (緊急停止) 信号', 'A3-11') + '<div class="azt"><span class="lh">信号</span><span class="lh">設定値</span><span class="lh">現在値</span><span class="lh">動作</span>';
  AZR.forEach(function (r) { saf += '<span class="lab">' + r[0] + '</span><span class="lab sv">' + r[1] + '</span><span class="dig"><span data-bv="' + r[2] + '">0</span></span>' + ind('動作', r[2] + 'L', 'rd'); });
  saf += '</div></div><div class="panel fix">' + ttl('АЗ・АП', 'A3-21') + strip('A3-22', 'АЗ 棒 挿入', 'azP', 0, 100, '%') + strip('A3-23', 'КС 挿入', 'ksP', 0, 100, '%') + strip('A3-24', '浮遊棒 挿入', 'pazP', 0, 100, '%') +
    '<div class="pps-cells"><div><span class="lab">АЗ</span><span class="grow">' + ind('作動', 'azOn', 'rd') + ind('待機', 'azRdy', 'gn') + '</span></div>' +
    '<div data-u="3"><span class="lab">АЗ 復帰</span><span class="brow b2"><button data-bact="az-reset">復帰</button></span></div>' +
    '<div><span class="lab">АП</span><span class="grow">' + ind('作動', 'apOn') + '</span></div></div></div>';
  saf += '<div class="panel fix">' + ttl('1 次系 状態', '62-31') + strip('62-32', '中性子出力', 'nP', 0, 120, '%', rzH(92)) + strip('62-33', '1 次 Na 流量', 'priF', 0, 120, '%', rzL(25)) +
    strip('62-34', '炉出口 Na', 'tOut', 300, 650, '℃', rzH(83)) + strip('62-35', '炉入口 Na', 'tIn', 250, 450, '℃', rzH(80)) + '</div></div>';
  saf += '<div class="col"><div class="panel fix">' + ttl('崩壊熱除去 AHX', '62-01') + strip('62-02', '崩壊熱', 'dH', 0, 150, 'MW') + strip('62-03', 'AHX-1 ダンパ', 'ahxD0', 0, 100, '%') + strip('62-04', 'AHX-2 ダンパ', 'ahxD1', 0, 100, '%') +
    strip('62-05', '2次 ループ1 温度', 'sH0', 250, 600, '℃') + strip('62-06', '2次 ループ2 温度', 'sH1', 250, 600, '℃') +
    '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells winb">' +
    cell('AHX-1', 'ahx-on-0', '起動', 'ahxon0', 'ahx-off-0', '停止', 'ahxoff0', null, null, 1) + cell('AHX-2', 'ahx-on-1', '起動', 'ahxon1', 'ahx-off-1', '停止', 'ahxoff1', null, null, 1) +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="b7ahx0"></div><div class="ma" data-ma="b7ahx1"></div></div></div></div>';
  saf += '<div class="panel fix">' + ttl('漏えい監視', '62-21') + strip('62-22', '炉容器 Na 液位', 'naL', -400, 400, 'mm', rzL(12) + rzH(88)) + strip('62-23', 'カバーガス 圧力', 'cgP', 0, 100, 'kPa', rzH(80));
  for (i = 0; i < 3; i++) saf += strip('62-2' + (i + 4), 'SG-' + (i + 1) + ' 水素', 'h2' + i, 0, 2, 'ppm', rzH(75));
  saf += '<div class="pps-cells">';
  for (i = 0; i < 3; i++) saf += cell('SG-' + (i + 1) + ' 隔離', 'sg-iso-' + i, '隔離', 'sgiso' + i, 'sg-noop-' + i, '通常', 'sgok' + i);
  saf += '</div></div>';
  saf += '<div class="panel fix">' + ttl('ГЦН-1 回転数', '62-51');
  for (i = 0; i < 3; i++) saf += strip('62-5' + (i + 2), 'ГЦН-1-' + (i + 1), 'p1r' + i, 0, 1000, 'rpm');
  saf += '</div></div>';
  saf += '</div></div>';

  /* ---- 記録・保守 ---- */
  var PENS = [['中性子出力', '%', 0, 120, '#b8321f', 'nP'], ['炉出口 Na', '℃', 300, 650, '#27407e', 'tOut'], ['炉入口 Na', '℃', 300, 650, '#4f7fc4', 'tIn'], ['1 次 流量', '%', 0, 120, '#2d7a36', 'flow'],
    ['燃料 平均', '℃', 0, 2500, '#8a5a14', 'tF'], ['Na 液位', 'mm', -400, 400, '#6a3d8f', 'naL'], ['主蒸気 圧力', 'MPa', 0, 18, '#1f7a75', 'stP'], ['給水 流量', 't/h', 0, 3600, '#a0662b', 'fw'],
    ['電気出力', 'MW', 0, 1000, '#c0398a', 'mw'], ['回転数', 'rpm', 0, 3600, '#555a5e', 'rpm'], ['復水器真空', 'kPa', 0, 100, '#3b6e2a', 'vac'], ['崩壊熱', 'MW', 0, 150, '#9a7d16', 'dH'],
    ['中性子束 (lg)', 'lg', -10, 1, '#2d7a36', 'lgN'], ['周期', 's', -20, 20, '#c0398a', 'per'], ['IHX 出口 (2 次)', '℃', 300, 650, '#b8321f', 'sH'], ['脱気器 水位', 'm', 0, 3.2, '#1f7a75', 'daL'], ['振動', 'mm/s', 0, 10, '#9a7d16', 'vib'], ['反応度 合計', 'pcm', -500, 500, '#8a5a14', 'rT']];
  var penOn; try { penOn = JSON.parse(localStorage.getItem('pps-b7-pens')); } catch (e) { penOn = null; }
  if (!Array.isArray(penOn) || penOn.length !== PENS.length) penOn = PENS.map(function (p, i) { return [0, 1, 6, 8].indexOf(i) >= 0; });
  var recH = '<div class="b7v"><div class="vgrid g2r">';
  recH += '<div class="col"><div class="panel grow">' + ttl('記録計', '42-11') + '<div class="pensel">' +
    PENS.map(function (p, i) { return '<label class="lab"><input type="checkbox" data-pen="' + i + '"' + (penOn[i] ? ' checked' : '') + '><i style="background:' + p[4] + '"></i>' + p[0] + '</label>'; }).join('') +
    '</div><div class="tbox"><canvas id="b7trR"></canvas></div></div></div>';
  recH += '<div class="col"><div class="panel evp">' + ttl('事象記録', '14-11') + '<div class="evlog" id="b7ev"></div></div>' +
    PPFix.html(ttl, '4号機 BN-800') +
    '<div class="panel fix">' + ttl('保存・読込', '14-21') + '<div class="pps-cells">';
  for (i = 1; i <= 3; i++) recH += '<div><span class="lab">枠 ' + i + '</span><span class="brow b2"><button data-bact="slot-save-' + i + '">保存</button><button data-bact="slot-load-' + i + '">読込</button></span><span class="lab slotinfo" data-slot="' + i + '">空</span></div>';
  recH += '</div></div></div></div></div>';

  /* 古い中身を置き換える (古い更新処理は外れた要素を書くだけで害はない) */
  /* ---- 欄の割り付け(列ごとに上から。js/pack.js) ---- */
  var LAYOUT = {
    nis: [['13-01', '13-11', '13-21', '13-61'], ['13-41', '13-51', '13-48', '13-91'], ['13-71', '31-11', '31-21', '13-81']],
    pri: [['31-50', '31-01', '31-61'], ['32-01', '32-11', '32-61'], ['32-40', '37-01']],
    tb: [['52-21', '55-01', '56-01'], ['53-01', '54-01', '55-11'], ['52-01', '56-11', '36-01']],
    saf: [['A3-11', 'A3-21', '62-31'], ['62-01', '62-21', '62-51'], ['33-01', '31-31', '32-21', '31-17']]
  };
  var packed = window.PPSPack('b7v', { pri: pri, sg: sg, tb: tb, nis: nis, saf: saf }, LAYOUT);
  Object.keys(packed).forEach(function (v) { $(v + 'Tab').innerHTML = packed[v]; });
  $('recTab').innerHTML = recH; $('sgTab').innerHTML = '';   // 前の画面の部品(bn800-ui.js が作る)は使わない
  ['priTab', 'tbTab', 'nisTab', 'safTab', 'recTab'].forEach(function (id) { $(id).style.padding = '0'; });
  if (window.PPSMA && PPSMA.scan) PPSMA.scan(document);
  if (window.B7NaMimic) B7NaMimic.mount();
  if (window.PPDial) {
    PPDial.fill('b7dHz', { min: 45, max: 55, major: 2, minor: 4, unit: 'Hz', digits: 0 });
    PPDial.fill('b7dKv', { min: 0, max: 30, major: 5, minor: 5, unit: 'kV', digits: 0 });
    PPDial.fill('b7dMW', { min: 0, max: 1000, major: 250, minor: 5, unit: 'MW', digits: 0 });
    PPDial.syncFill('b7sync', 'b7syncN');
  }

  /* ---------------- 操作 ---------------- */
  function act(a) {
    var sim = S(), m, g = sim.getState();
    if (a === 'hold-rel') { sim.holdRelease(); return true; }
    var fx = PPFix.act(sim, a); if (fx !== null) return fx;
    if ((m = /^vb-(open|close)$/.exec(a))) return sim.valveCmd('vb', m[1] === 'open') || true;   // 真空破壊弁は配管操作の弁と同じ 1 つ
    var r = fc.act(a); if (r !== null && r !== undefined) return r;
    if ((m = /^p1-(start|stop)-(\d)$/.exec(a))) { m[1] === 'start' ? sim.pumpStart(+m[2]) : sim.pumpStop(+m[2]); return true; }
    if ((m = /^p2-(start|stop)-(\d)$/.exec(a))) { m[1] === 'start' ? sim.pump2Start(+m[2]) : sim.pump2Stop(+m[2]); return true; }
    if ((m = /^pony-(on|off)-(\d)$/.exec(a))) { sim.pony(+m[2], m[1] === 'on'); return true; }
    if ((m = /^ahx-(on|off)-(\d)$/.exec(a))) { sim.ahxSet(+m[2], m[1] === 'on'); return true; }
    if ((m = /^ct-(on|off)-(\d)$/.exec(a))) { M.ct[+m[2]].on = m[1] === 'on'; return true; }
    if ((m = /^sg-iso-(\d)$/.exec(a))) { if (!g.sgIsolated[+m[1]]) sim.sgIsolate(+m[1]); return true; }
    if ((m = /^sg-noop-(\d)$/.exec(a))) { sim.sgRestore(+m[1]); return true; }
    if ((m = /^sec-drain-(\d)$/.exec(a))) { sim.loop2Drain(+m[1]); return true; }
    if ((m = /^sec-fill-(\d)$/.exec(a))) { sim.loop2Fill(+m[1]); return true; }
    if (a === 'heat-pri-on') { M.heat.pri = true; return true; } if (a === 'heat-pri-off') { M.heat.pri = false; return true; }
    if (a === 'heat-sec-on') { M.heat.sec = true; return true; } if (a === 'heat-sec-off') { M.heat.sec = false; return true; }
    if ((m = /^ar-(sup|vent)-(open|close)$/.exec(a))) return sim.valveCmd(m[1] === 'sup' ? 'arSupV' : 'arVntV', m[2] === 'open') || true;
    if ((m = /^fwp-(on|off)-(\d)$/.exec(a))) { sim.feedPump(+m[2] - 1, m[1] === 'on'); return true; }
    if (a === 'by-auto') { sim.setBypassAuto(true); return true; } if (a === 'by-man') { sim.setBypassAuto(false); return true; }
    if (a === 'lube-start') { M.lube.run = true; return true; } if (a === 'lube-stop') { if (g.rpm > 10 || M.tgRpm > 0.5) return '回転中は止められない'; M.lube.run = false; return true; }
    if (a === 'ehc-start') { M.ehc.run = true; return true; } if (a === 'ehc-stop') { M.ehc.run = false; return true; }
    if (a === 'tdrain-open') { M.drainOpen = true; return true; } if (a === 'tdrain-close') { M.drainOpen = false; return true; }
    if (a === 'auxst-open') { M.auxSt = true; return true; } if (a === 'auxst-close') { M.auxSt = false; return true; }
    if (a === 'gland-start') { if (!M.auxSt) return '補助蒸気が閉じている'; M.gland.run = true; return true; } if (a === 'gland-stop') { M.gland.run = false; return true; }
    if (a === 'tgear-on') { if (!M.lube.run) return '潤滑油ポンプが止まっている'; M.tgear = true; return true; } if (a === 'tgear-off') { M.tgear = false; return true; }
    if ((m = /^hold-(\d+)$/.exec(a))) { if (g.brk) return '並列中は動かせない'; sim.setSpeedTarget(+m[1]); return true; }
    if ((m = /^rate-(\d)$/.exec(a))) { sim.setAccel(+m[1] * 5); return true; }
    if (a === 'tg-trip') { sim.tgTrip('手動'); return true; } if (a === 'tg-reset') { sim.tgReset(); return true; }
    if (a === 'avr-on') { M.avr = true; return true; } if (a === 'avr-off') { if (g.brk) return '並列中は切れない'; M.avr = false; return true; }
    if (a === 'az-reset') { sim.azReset(); return true; }
    if ((m = /^slot-(save|load)-(\d)$/.exec(a))) { slot(m[1], +m[2]); return true; }
    if (a === 'brk-open') { sim.breaker(false); return true; } if (a === 'brk-close') { if (!M.avr) return '励磁が入っていない'; sim.breaker(true); return true; }
    return null;
  }
  var SLOTKEY = 'pps_bn800_slot_';
  function slot(op, n) {
    var s = S();
    if (op === 'save') {
      var o = {}; Object.keys(s).forEach(function (k) { var v = s[k]; if (typeof v !== 'function' && k !== 'ic') o[k] = v; });
      var g = s.getState(); localStorage.setItem(SLOTKEY + n, JSON.stringify({ label: new Date().toLocaleString('ja-JP') + ' 出力 ' + (g.powerFrac * 100).toFixed(1) + '%', ic: s.ic && s.ic.id, drv: window.PPDrive ? PPDrive.pack() : '', alm: window.PPPut && PPPut.packSnap ? PPPut.packSnap() : null, st: o, aux: { M: M, fc: fc.serialize() } }));
    } else {
      var d = null; try { d = JSON.parse(localStorage.getItem(SLOTKEY + n) || 'null'); } catch (e) { d = null; }
      if (!d && localStorage.getItem(SLOTKEY + n) == null) return;
      if (!d || !PPBopCommon.checkSave(d.st, JSON.stringify(s)) || (d.aux && !PPBopCommon.checkSave(d.aux.M, JSON.stringify(M)))) {   // 壊れた保存は読まず、盤の状態を変えない
        [].forEach.call(document.querySelectorAll('.slotinfo'), function (el) { if (+el.dataset.slot === +n) el.textContent = '読込不可 (壊れた保存)'; });
        return;
      }
      PPBopCommon.dropLate(s, d.st); Object.keys(d.st).forEach(function (k) { s[k] = d.st[k]; });
      if (d.aux) { Object.assign(M, d.aux.M); fc.restore(d.aux.fc); }   // 補機 (この盤の状態)。前の版の保存には入っていない
      if (s._mb) delete s._mb; if (window.PPDrive) PPDrive.restore(d.drv);   // 前の運転の途中のポンプ・弁・電動機を残さない
      if (window.PPPut && PPPut.loadSnap) PPPut.loadSnap(d.alm);
      hist.length = 0;
    }
    slotInfo();
  }
  function slotInfo() {
    [].forEach.call(document.querySelectorAll('.slotinfo'), function (el) {
      var d = null; try { d = JSON.parse(localStorage.getItem(SLOTKEY + el.dataset.slot) || 'null'); } catch (e) { d = null; }
      el.textContent = d ? d.label : '空';
      // 盤に字は出さない。保存のある枠は「読込」が点く(2026-12-29 ユーザーの指示「こういうとこに文字出すな」)
      var lb = document.querySelector('[data-bact="slot-load-' + el.dataset.slot + '"]'); if (lb) { lb.classList.toggle('on', !!d); lb.setAttribute('aria-pressed', d ? 'true' : 'false'); }
    });
  }
  slotInfo();
  document.addEventListener('change', function (e) {
    var c = e.target; if (!c.dataset || c.dataset.pen == null) return;
    penOn[+c.dataset.pen] = c.checked; try { localStorage.setItem('pps-b7-pens', JSON.stringify(penOn)); } catch (x) {}
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.b7v [data-bact]'); if (!b) return;
    var r = act(b.dataset.bact); if (typeof r === 'string') note(r);
    render();
  });

  /* ---------------- 記録計 (2号機と同じ多軸目盛) ---------------- */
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
      hist.forEach(function (p) { if (p.t < t0) return; var v = q.get(p), xx = x1 - (t1 - p.t) / SPAN * (x1 - x0), yy = y1 - clamp(q.inv ? 0.5 + 0.5 * q.hi / v : (v - q.lo) / (q.hi - q.lo), -0.02, 1.02) * (y1 - y0); if (!on) { c.moveTo(xx, yy); on = true; } else c.lineTo(xx, yy); });
      c.stroke();
    });
    c.restore();
    series.forEach(function (q) { var lv = q.get(hist[hist.length - 1]), yy = y1 - clamp(q.inv ? 0.5 + 0.5 * q.hi / lv : (lv - q.lo) / (q.hi - q.lo), 0, 1) * (y1 - y0); c.fillStyle = q.color; c.beginPath(); c.moveTo(x1 + 0.5 * k, yy); c.lineTo(x1 + 7 * k, yy - 4 * k); c.lineTo(x1 + 7 * k, yy + 4 * k); c.closePath(); c.fill(); });
  }
  function P(lo, hi, unit, color, f, dec) { return { lo: lo, hi: hi, unit: unit, color: color, get: f, dec: dec || 0, inv: unit === 's' }; }   // inv: 周期計の目盛(1/T。まん中が ∞)
  var TR = {
    b7trN: [P(-10, 1, 'lg', '#b8321f', function (p) { return p.lgN; }), P(0, 120, '%', '#27407e', function (p) { return p.nP; }), P(-20, 20, 's', '#2d7a36', function (p) { return p.per; }), P(0, 2500, '℃', '#8a5a14', function (p) { return p.tF; })],
  };

  /* ---------------- 表示 ---------------- */
  function vis(id) { return PPBoard4.seen(id); }   // 1 つのタブに、いくつかの画面の欄が並ぶことがある(js/board4.js)
  function render() {
    var drF = window.PPDrive ? PPDrive.fr(M) : {};   // 補機の回転・開きの割合(js/drive.js)
    var sim = S(); if (!sim) return; var g = sim.getState(), f = fc.state;
    var tab = ['priTab', 'tbTab', 'nisTab', 'safTab', 'recTab'].some(vis); if (!tab) { var mt = performance.now(); if (!vis('mainTab') || mt - (render.t || -1e9) < 500) return; render.t = mt; } if (!$('views')) return;   // 主操作盤に入れた警報窓の分
    var root = $('views');
    var o2s = Math.max(M.ct[1].o2, M.ct[2].o2, M.ct[3].o2), heatT = M.heat.pri ? Math.max(g.tIn, 230) : g.tIn;
    var cwN = f.cond.cw.filter(function (c) { return c.run; }).length;
    var V = {
      p1N: g.pumpOn.filter(Boolean).length, p2N: g.pump2On.filter(Boolean).length, fpN: g.feedOn,
      priF: fmt(g.flowFrac * 100, 1), tIn: fmt(g.tIn), tOut: fmt(g.tOut), tCore: fmt(g.tCoreOut), naL: fmt(g.naLevelMm), cgP: fmt(g.coverGasMPa * 1000, 1), cgP2: fmt(g.coverGasMPa * 1000, 1),
      o2p: fmt(M.ct[0].o2, 1), ptp: fmt(110 + M.ct[0].o2 * 7), ctf0: fmt(M.ct[0].flow), ctf1: fmt(M.ct[1].flow), ctf2: fmt(M.ct[2].flow), ctf3: fmt(M.ct[3].flow),
      drT: fmt(M.drain.tank), heatT: fmt(heatT), ahxD0: fmt(g.ahxDamper[0] * 100), ahxD1: fmt(g.ahxDamper[1] * 100), o2s: fmt(o2s, 1),
      daL: fmt(f.da.level, 2), daP: fmt(f.da.press, 2), daLv: fmt(f.da.lvValve * 100), fwT: fmt(g.feedFlow * 3.6), fwTemp: fmt(sim.feedT()), fwF: fmt(g.feedFlow * 3.6), fwV: fmt(g.feedValve * 100), stP: fmt(g.steamP, 2), stT: fmt(g.steamT),
      lubeP: fmt(M.lube.p, 2), ehcP: fmt(M.ehc.p, 1), glP: fmt(M.gland.p, 2), tgRpm: fmt(M.tgRpm, 1),
      vib: fmt(M.vib, 1), dexp: (M.dexp >= 0 ? '+' : '') + fmt(M.dexp, 1), brgT: fmt(M.brgT), metT: fmt(M.metT), stF: fmt(g.steamFlow * 3.6), tvP: fmt(g.tv * 100),
      rpm: fmt(g.rpm), ldSet: fmt(sim.loadSet || 0), grid: '50.00', h2P: '0.40',
      vac: fmt(g.vacuum, 1), nP: fmt(g.powerFrac * 100, 1), tF: fmt(g.tFuel), dH: fmt((g.decayFrac || 0) * 2100, 1), hwL: fmt(f.hw.level), byP: fmt(g.bypass * 100), byF: fmt(g.bypass * 0.6 * 876 * 3.6 * Math.max(g.steamP, 0) / 13.7), cpF: fmt(f.cpFlowTph), cst: fmt((f.cst[0] + f.cst[1]) * 50), dwTank: fmt(f.dw.tank * 100), secCond: fmt(f.secCond, 2), pol0: fmt(f.pol[0].cap * 100), pol1: fmt(f.pol[1].cap * 100)
    };
    for (var j = 0; j < 3; j++) {
      V['p1rpm' + j] = fmt(g.pumpRpm[j]); V['p2rpm' + j] = fmt(g.pump2Rpm[j]);
      V['sH' + j] = fmt(g.secHot[j]); V['sC' + j] = fmt(g.secCold[j]); V['qL' + j] = fmt(g.qLoop[j]); V['h2' + j] = fmt(g.h2Sg[j], g.h2Sg[j] < 9.995 ? 2 : 1); V['qS' + j] = fmt(g.qSgLoop[j]);
      var r1 = g.pumpRpm[j] / 970, r2 = g.pump2Rpm[j] / 1000;
      V['m1A' + j] = fmt(g.pumpOn[j] ? 120 + 380 * r1 * r1 * r1 : 0); V['m1B' + j] = fmt(30 + 25 * r1);
      V['m2A' + j] = fmt(g.pump2On[j] ? 90 + 260 * r2 * r2 * r2 : 0); V['m2B' + j] = fmt(30 + 22 * r2); V['m2D' + j] = fmt(M.drain.sec[j] + 84 * (g.loop2Drain ? g.loop2Drain[j] : 0)); V['sw' + j] = fmt(g.sgWater[j] * 100);
      V['cw' + (j + 1) + 'f'] = fmt(58 * drF['cw' + (j + 1)]);
    }
    var NUM = {
      priF: g.flowFrac * 100, tIn: g.tIn, tOut: g.tOut, tCore: g.tCoreOut, naL: g.naLevelMm, cgP: g.coverGasMPa * 1000, cgP2: g.coverGasMPa * 1000,
      o2p: M.ct[0].o2, ptp: 110 + M.ct[0].o2 * 7, drT: M.drain.tank, o2s: o2s, daL: f.da.level, daP: f.da.press, daLv: f.da.lvValve * 100,
      fwTemp: sim.feedT(), fwF: g.feedFlow * 3.6, fwV: g.feedValve * 100, stP: g.steamP, stT: g.steamT, vib: M.vib, dexp: M.dexp, brgT: M.brgT, metT: M.metT, stF: g.steamFlow * 3.6, tvP: g.tv * 100, vac: g.vacuum, nP: g.powerFrac * 100, tF: g.tFuel, dH: (g.decayFrac || 0) * 2100, hwL: f.hw.level, byP: g.bypass * 100, byF: g.bypass * 0.6 * 876 * 3.6 * Math.max(g.steamP, 0) / 13.7, cst: (f.cst[0] + f.cst[1]) * 50, dwTank: f.dw.tank * 100, secCond: f.secCond
    };
    var n = Math.max(g.powerFrac, 1e-12), lgS = Math.log10(n * 1e9), lgI = Math.log10(n) - 3, rp = g.rhoPcm || {};
    if (sim._rod0 == null) sim._rod0 = rp.rod || 0;
    var sr = clamp(lgS, 0, 6), ir = clamp(lgI, -11, -3), azq = [g.powerFrac * 100, g.period, g.tOut, g.flowFrac * 100, g.pumpOn.filter(Boolean).length, g.naLevelMm, Math.max.apply(null, g.h2Sg), g.paz * 100];
    var X = { sr1: sr, sr2: clamp(lgS - 0.04, 0, 6), ir1: ir, ir2: clamp(lgI + 0.03, -11, -3), pr1: g.powerFrac * 100.4, pr2: g.powerFrac * 99.7, pr3: g.powerFrac * 100.2, pr4: g.powerFrac * 99.5,
      rRod: (rp.rod || 0) - sim._rod0, rDop: rp.doppler || 0, rNa: rp.na || 0, rAx: rp.axial || 0, rRad: rp.radial || 0, rTot: rp.total || 0, ksP: g.ks * 100, rsP: g.rs * 100, azP: g.az * 100, pazP: g.paz * 100,
      h20: g.h2Sg[0], h21: g.h2Sg[1], h22: g.h2Sg[2], pfr: g.flowFrac > 0.01 ? g.powerFrac / g.flowFrac * 100 : 0, sH0: g.secHot[0], sH1: g.secHot[1], p1r0: g.pumpRpm[0], p1r1: g.pumpRpm[1], p1r2: g.pumpRpm[2] };
    Object.keys(X).forEach(function (k) { NUM[k] = X[k]; V[k] = fmt(X[k], /^(sr|ir)/.test(k) ? 1 : /^h2/.test(k) ? 2 : /^pr/.test(k) ? 1 : 0); });
    V.srC = n < 1e-4 ? fmt(n * 1e9) : '------'; V.sur = g.period > 0 && g.period < 9999 ? fmt(26 / g.period, 2) : '0.00'; V.per = g.period > 0 && g.period < 9999 ? fmt(g.period) : '∞';
    V.thMW = fmt(g.thermalMW || g.powerFrac * 2100); V.dH2 = V.dH;
    V.z0 = fmt(azq[0], 1) + ' %'; V.z1 = V.per + ' s'; V.z2 = fmt(azq[2]) + ' ℃'; V.z3 = fmt(azq[3]) + ' %'; V.z4 = azq[4] + ' 台'; V.z5 = fmt(azq[5]) + ' mm'; V.z6 = fmt(azq[6], 2) + ' ppm'; V.z7 = fmt(azq[7]) + ' %';
    PPSHold.nums(sim, V);
    [].forEach.call(root.querySelectorAll('[data-bv]'), function (el) { var k = el.dataset.bv; if (k in V && el.textContent !== String(V[k])) el.textContent = V[k]; });
    [].forEach.call(root.querySelectorAll('[data-bm]'), function (el) { var k = el.dataset.bm; if (k in NUM) PPPut.S(el, 'left', PPPut.P(clamp((NUM[k] - +el.dataset.lo) / (+el.dataset.hi - +el.dataset.lo) * 100, 0, 100))); });
    // Ar の弁は配管操作の 1 つだけ。前の版の保存で盤のボタンの「開」が残っていたら、その弁に移す
    if (sim.arSup) { sim.arSup = false; sim.pv.arSupV.p = 1; } if (sim.arVent) { sim.arVent = false; sim.pv.arVntV.p = 1; }
    var arO = sim.pvPos('arSupV') > 0.5, arV = sim.pvPos('arVntV') > 0.5;
    var O = {
      fwp11: g.fwOn[0], fwp01: !g.fwOn[0], fwp12: g.fwOn[1], fwp02: !g.fwOn[1], fwp13: g.fwOn[2], fwp03: !g.fwOn[2], fwA: sim.feedAuto, fwM: !sim.feedAuto, byA: !!sim.bypassAuto, byM: !sim.bypassAuto,
      hpOn: M.heat.pri, hpOff: !M.heat.pri, hsOn: M.heat.sec, hsOff: !M.heat.sec, arsO: arO, arsC: !arO, arvO: arV, arvC: !arV,
      lubeOn: M.lube.run, lubeOff: !M.lube.run, ehcOn: M.ehc.run, ehcOff: !M.ehc.run, drnO: M.drainOpen, drnC: !M.drainOpen, auxO: M.auxSt, auxC: !M.auxSt,
      glOn: M.gland.run, glOff: !M.gland.run, tgOn: M.tgear, tgOff: !M.tgear, h1000: g.speedTarget === 1000, h2000: g.speedTarget === 2000, h3000: g.speedTarget === 3000,
      r1: g.accel < 7.5, r2: g.accel >= 7.5 && g.accel < 12.5, r3: g.accel >= 12.5, tgTr: g.tgTripped, avrOn: M.avr, avrOff: !M.avr, brkOn: g.brk, brkOff: !g.brk,
      vpOn: f.cond.vp, vpOff: !f.cond.vp, pol0u: f.pol[0].use, pol0r: f.pol[0].regen > 0, pol1u: f.pol[1].use, pol1r: f.pol[1].regen > 0, dwOn: f.dw.run, dwOff: !f.dw.run && !(f.dw.regen > 0), dwRg: f.dw.regen > 0, mu1On: f.mu[0].run, mu1Off: !f.mu[0].run, mu2On: f.mu[1].run, mu2Off: !f.mu[1].run, vbO: f.cond.vbOpen, vbC: !f.cond.vbOpen
    };
    var BL = {};   // 遷移中 (ドレン・充填の途中) は、光っている方の押ボタンが点滅
    for (j = 0; j < 4; j++) { O['cton' + j] = M.ct[j].on; O['ctoff' + j] = !M.ct[j].on; }
    for (j = 0; j < 3; j++) {
      O['p1on' + j] = g.pumpOn[j]; O['p1off' + j] = !g.pumpOn[j]; O['pnon' + j] = !!sim.ponyOn[j]; O['pnoff' + j] = !sim.ponyOn[j];
      O['p2on' + j] = g.pump2On[j]; O['p2off' + j] = !g.pump2On[j]; O['sgiso' + j] = g.sgIsolated[j]; O['sgok' + j] = !g.sgIsolated[j]; var dj = g.loop2Drain ? g.loop2Drain[j] : 0; var fl = !!(g.loop2Fill && g.loop2Fill[j]); O['sdr' + j] = dj > 0 && !fl; O['sfl' + j] = !(dj > 0) || fl; BL['sdr' + j] = dj > 0 && dj < 1 && !fl; BL['sfl' + j] = fl;
      O['cw' + (j + 1) + 'On'] = f.cond.cw[j].run; O['cw' + (j + 1) + 'Off'] = !f.cond.cw[j].run; O['cp' + (j + 1) + 'On'] = f.cp[j].run; O['cp' + (j + 1) + 'Off'] = !f.cp[j].run;
    }
    for (j = 0; j < 2; j++) { O['ahxon' + j] = g.ahx[j]; O['ahxoff' + j] = !g.ahx[j]; }
    var al = g.alarms || {};
    O.blkP = g.powerFrac > 1.05; O.blkT = g.period > 0 && g.period < 20; O.blkA = g.azActive; O.armOk = g.powerFrac >= 0.17; O.armA = g.rsAuto; O.apOn = (sim.setback || 0) > 0;
    O.azOn = g.azActive; O.azRdy = !g.azActive;
    O.z0L = g.powerFrac > 1.07; O.z1L = g.period > 0 && g.period < 20; O.z2L = g.tOut > 560; O.z3L = g.powerFrac > 0.05 && g.flowFrac < 0.7 * Math.max(g.powerFrac, 0.4);
    O.z4L = g.pumpOn.filter(Boolean).length < 2; O.z5L = !!al.NA_LVL_LO; O.z6L = !!al.SG_H2; O.z7L = g.paz > 0.05;
    PPPrLamps.set(O, [100.4, 99.7, 100.2, 99.5].map(function (k) { return g.powerFrac * k; }), 105, 110, g.azActive, sim.azReason === '出力 110%');   // 105 % = КС 引抜阻止、110 % = АЗ
    Object.assign(O, { anN1: g.powerFrac > 1.05, anN2: g.period > 0 && g.period < 20, anN3: g.tOut > 560, anN4: O.z3L, anN5: O.z4L, anN6: !!al.NA_LVL_LO, anN7: !!al.SG_H2, anN8: g.paz > 0.05,
      anN9: g.azActive, anNA: !g.rsAuto, anNB: (sim.setback || 0) > 0, anNC: O.blkP || O.blkT });
    [].forEach.call(root.querySelectorAll('.anng:not([data-fill])'), function (gd) {   // 最後の段の端数だけ予備窓で埋める (空の段は作らない)
      gd.dataset.fill = '1'; var n = gd.children.length;
      while (n % 4) { var sp = document.createElement('span'); sp.className = 'spare'; gd.appendChild(sp); n++; }
    });
    PPSHold.lamps(sim, O);
    [].forEach.call(root.querySelectorAll('[data-bo]'), function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); if (k in BL) el.classList.toggle('blink', !!BL[k]); });
    if (vis('tbTab') && window.PPDial) {
      PPDial.set('b7dHz', g.brk ? 50 : g.rpm / 60); PPDial.set('b7dKv', M.avr && g.rpm > 2800 ? 24 : 0); PPDial.set('b7dMW', g.elecMW);
      PPDial.sync('b7syncN', g.brk ? 0 : M.phase, g.brk ? 0 : g.rpm / 3000 * 50 - 50, g.t);
    }
    if (window.B7TurbMimic) B7TurbMimic.update(g); if (window.B7NaMimic) B7NaMimic.update(g);
    if (vis('recTab')) {
      PPFix.draw(S()); var ev = $('b7ev'); if (ev) PPPut.H(ev, g.events.slice().reverse().map(function (e) { var t = Math.max(0, Math.floor(e.t || 0)); return ('0' + (t / 3600 | 0)).slice(-2) + ':' + ('0' + ((t / 60 | 0) % 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2) + ' ' + e.msg; }).join('<br>'));
      TR.b7trR = PENS.filter(function (p, i) { return penOn[i]; }).map(function (p) { return P(p[2], p[3], p[1], p[4], function (q) { return q[p[5]]; }, p[1] === 'MPa' ? 1 : 0); });
    }
    [].forEach.call(root.querySelectorAll('canvas'), function (cv) { if (TR[cv.id]) drawTrend(cv, TR[cv.id]); });
  }

  var last = performance.now(), lastSimT = null, auxSim = null;
  function syncAux(sim) { if (sim !== auxSim) { if (auxSim) { resetAux(sim); hist.length = 0; lastSimT = sim.t; } auxSim = sim; } }   // 初期条件を選び直した時
  var aux = window.__bn800Bop = window.PPBopCommon.mpAux(M, fc, step, function () { syncAux(S()); });   // マルチプレイ (js/mp-plant.js) が補機の状態を送る
  setInterval(function () {
    var sim = S(); if (!sim) return; var g = sim.getState();
    syncAux(sim);
    var dt = lastSimT == null ? 0 : clamp(g.t - lastSimT, 0, 30); lastSimT = g.t;
    if (dt > 0) aux.step(dt);
    if (sim._rod0 == null) sim._rod0 = (g.rhoPcm || {}).rod || 0;
    if (!hist.length || g.t - hist[hist.length - 1].t >= 1) {
      hist.push({ t: g.t, tOut: g.tOut, tIn: g.tIn, flow: g.flowFrac * 100, naL: g.naLevelMm, sH: Math.max.apply(null, g.secHot), stP: g.steamP, fw: g.feedFlow * 3.6,
        daL: fc.state.da.level, rpm: g.rpm, vac: g.vacuum, vib: M.vib, mw: g.elecMW,
        lgN: Math.log10(Math.max(g.powerFrac, 1e-10)), nP: g.powerFrac * 100, per: g.period && Math.abs(g.period) < 9999 ? g.period : Infinity, tF: g.tFuel, dH: (g.decayFrac || 0) * 2100,
        rT: (g.rhoPcm || {}).total || 0, rR: ((g.rhoPcm || {}).rod || 0) - (sim._rod0 || 0), rD: (g.rhoPcm || {}).doppler || 0, rN: (g.rhoPcm || {}).na || 0 });
      if (hist.length > SPAN + 10) hist.shift();
    }
    render();
  }, 250);
  // タブを開いたらすぐ中身を書く(次の 0.25 秒を待つと、空の表示が一瞬見え、窓の数字の位置合わせ js/bezel.js も空のまま測ってずれる)
  document.addEventListener('click', function () { setTimeout(function () { if (S()) render(); }, 0); }, true);
  window.__b7bop = { fc: fc, M: M, act: act };
})();
