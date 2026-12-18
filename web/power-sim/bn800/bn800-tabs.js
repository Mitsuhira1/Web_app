/* 7号機 BN-800 サブタブ (1次系・IHX / 2次系・SG / タービン・復水器) を 2号機 PWR と同じ密度の盤にする。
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
  function fmt(v, d) { return (isFinite(v) ? v : 0).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  var icId = (new URLSearchParams(location.search).get('ic')) || 'rated';
  var cold = icId === 'cold';
  var RATED_TPH = 876 * 3.6;

  /* ---------------- モデル ---------------- */
  var fc = window.PPBopCommon.createFeedCond({ flowRatedTph: RATED_TPH, cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, cold: cold, daRatedP: 0.69 });
  var M = {
    ct: [{ on: !cold, o2: 3, flow: 0 }, { on: !cold, o2: 3, flow: 0 }, { on: !cold, o2: 3, flow: 0 }, { on: !cold, o2: 3, flow: 0 }],   // 0: 1次, 1–3: 2次ループ
    heat: { pri: true, sec: true },
    drain: { tank: 12, sec: [8, 8, 8] },
    ar: { sup: false, vent: false },
    lube: { run: !cold, p: cold ? 0 : 0.15 }, ehc: { run: !cold, p: cold ? 0 : 11.0 },
    drainOpen: cold, auxSt: !cold, gland: { run: !cold, p: cold ? 0 : 0.03 },
    tgear: cold, tgRpm: 0, avr: !cold, hold: 3000, rate: 2,
    vib: 1.2, dexp: 0.4, brgT: cold ? 25 : 64, metT: cold ? 30 : 470, phase: 0
  };
  var msg = '';
  function note(t) { msg = t; var el = $('b7note'); if (el) el.textContent = t; }

  function step(dt) {
    var sim = S(), g = sim.getState();
    var stTph = g.steamFlow * 3.6, fwTph = g.feedFlow * 3.6;
    // 循環水ポンプの台数 → エンジンの循環水 (0 台で停止)
    var cwN = fc.state.cond.cw.filter(function (c) { return c.run; }).length;
    if ((cwN > 0) !== !!sim.cwOn) sim.setCW(cwN > 0);
    var r = fc.step(dt, { steamFlowTph: stTph, feedFlowTph: fwTph, auxSt: M.auxSt, bypassFlowTph: 0 });
    // Na 純化 (コールドトラップ): 運転で O2 は 1 ppm へ、止めると上がる。閉塞温度は O2 から
    M.ct.forEach(function (c, i) {
      c.flow = c.on ? (i === 0 ? 14 : 9) : 0;
      c.o2 = clamp(relax(c.o2, c.on ? 1.0 : 12, dt, c.on ? 900 : 4000), 0.5, 20);
    });
    // カバーガス Ar
    if (M.ar.sup) sim.coverGas = Math.min(0.08, sim.coverGas + 0.00002 * dt);
    if (M.ar.vent) sim.coverGas = Math.max(0.0, sim.coverGas - 0.00002 * dt);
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
    return r;
  }

  /* ---------------- 盤の部品 ---------------- */
  function strip(tno, name, k, lo, hi, unit, rz) {
    return '<div class="strip"><span class="nm"><span class="tno">' + tno + '</span>' + name + '</span><div class="bar" data-range="' + lo + ',' + hi + '">' + (rz || '') +
      '<div class="mk" data-bm="' + k + '" data-lo="' + lo + '" data-hi="' + hi + '"></div></div><span class="dig val"><span data-bv="' + k + '">0</span><span class="unit">' + unit + '</span></span></div>';
  }
  function rzL(p) { return '<div class="rz lft" style="left:0;width:' + p + '%"></div>'; }
  function rzH(p) { return '<div class="rz" style="left:' + p + '%;right:0"></div>'; }
  function cell(lab, a1, t1, o1, a2, t2, o2, dig, unit, lens) {
    return '<div><span class="lab">' + lab + '</span><button data-bact="' + a1 + '"' + (lens ? ' data-lens="gn"' : '') + ' data-bo="' + o1 + '">' + t1 + '</button>' +
      '<button data-bact="' + a2 + '"' + (lens ? ' data-lens="rd"' : '') + ' data-bo="' + o2 + '">' + t2 + '</button>' +
      (dig ? '<span class="dig"><span data-bv="' + dig + '">0</span><span class="unit">' + unit + '</span></span>' : '') + '</div>';
  }
  function ttl(t, tag, extra) { return '<div class="pttl"><span class="mp">' + t + '</span><span class="tagplate">' + tag + '</span>' + (extra || '') + '</div>'; }
  function rec(id, tag, pens) {
    return '<div class="panel grow">' + ttl('記録計', tag) + '<div class="tleg">' + pens.map(function (p) { return '<span class="lab"><i style="background:' + p[1] + '"></i>' + p[0] + '</span>'; }).join('') +
      '</div><div class="tbox"><canvas id="' + id + '"></canvas></div></div>';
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
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次主循環ポンプ ГЦН-1', '31-01', '<span style="margin-left:auto" class="lab"><span class="num" data-bv="p1N">3</span> 台 運転</span>') +
    strip('31-02', '1 次 Na 流量', 'priF', 0, 120, '%', rzL(25)) + '<div class="pps-cells winb">';
  for (var i = 0; i < 3; i++) pri += cell('ГЦН-1-' + (i + 1), 'p1-start-' + i, '起動', 'p1on' + i, 'p1-stop-' + i, '停止', 'p1off' + i, 'p1rpm' + i, 'rpm', 1);
  for (i = 0; i < 3; i++) pri += cell('ポニー ' + (i + 1), 'pony-on-' + i, '入', 'pnon' + i, 'pony-off-' + i, '切', 'pnoff' + i);
  pri += '</div><div class="marow3"><div class="ma" data-ma="b7s1_0"></div><div class="ma" data-ma="b7s1_1"></div><div class="ma" data-ma="b7s1_2"></div></div></div>';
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
    '<div class="pps-cells winb">' + cell('Ar 補給弁', 'ar-sup-open', '開', 'arsO', 'ar-sup-close', '閉', 'arsC') + cell('Ar 放出弁', 'ar-vent-open', '開', 'arvO', 'ar-vent-close', '閉', 'arvC') + '</div>' + strip('31-42', 'Na ドレン槽', 'drT', 0, 100, '%', rzH(90)) +
    '<div class="pps-cells winb">' + cell('1 次 予熱', 'heat-pri-on', '入', 'hpOn', 'heat-pri-off', '切', 'hpOff', 'heatT', '℃') + '</div></div>';
  pri += '<div class="panel grow">' + ttl('崩壊熱除去 AHX', '33-01') + '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells winb">' +
    cell('AHX-1', 'ahx-on-0', '起動', 'ahxon0', 'ahx-off-0', '停止', 'ahxoff0', 'ahxD0', '%', 1) + cell('AHX-2', 'ahx-on-1', '起動', 'ahxon1', 'ahx-off-1', '停止', 'ahxoff1', 'ahxD1', '%', 1) +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="b7ahx0"></div><div class="ma" data-ma="b7ahx1"></div></div></div></div>' + MOT('ГЦН-1 電動機', '31-61', 'ГЦН-1', 'm1') + '</div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('1 次系 模式図', '31-50') + '<div class="tsmimic"></div></div>' + rec('b7trP', '31-51', [['炉出口 Na', '#b8321f'], ['炉入口 Na', '#27407e'], ['1 次 流量', '#2d7a36'], ['Na 液位', '#8a5a14']]) + '</div>';
  pri += '</div></div>';

  /* ---- 2次系・SG ---- */
  var sg = '<div class="b7v"><div class="vgrid g3p">';
  sg += '<div class="col"><div class="panel fix">' + ttl('2 次主循環ポンプ ГЦН-2', '32-01', '<span style="margin-left:auto" class="lab"><span class="num" data-bv="p2N">3</span> 台 運転</span>') + '<div class="pps-cells winb">';
  for (i = 0; i < 3; i++) sg += cell('ГЦН-2-' + (i + 1), 'p2-start-' + i, '起動', 'p2on' + i, 'p2-stop-' + i, '停止', 'p2off' + i, 'p2rpm' + i, 'rpm', 1);
  sg += '</div><div class="marow3"><div class="ma" data-ma="b7s2_0"></div><div class="ma" data-ma="b7s2_1"></div><div class="ma" data-ma="b7s2_2"></div></div></div>';
  sg += '<div class="panel grow">' + ttl('2 次 Na ループ温度', '32-11') + '<div class="lp3"><span></span><span class="lh">ループ 1</span><span class="lh">ループ 2</span><span class="lh">ループ 3</span>';
  [['sH', '℃', 'IHX 出口'], ['sC', '℃', 'SG 出口'], ['qL', 'MW', 'IHX 伝熱'], ['qS', 'MW', 'SG 伝熱'], ['sw', '%', 'SG 水保有量'], ['h2', 'ppm', 'SG 水素計']].forEach(function (r) {
    sg += '<span class="lab">' + r[2] + '</span>';
    for (var j = 0; j < 3; j++) sg += '<span class="dig"><span data-bv="' + r[0] + j + '">0</span><span class="unit">' + r[1] + '</span></span>';
  });
  sg += '</div>' +
    '<div class="pps-cells winb" style="margin-top:4px">';
  for (i = 0; i < 3; i++) sg += cell('SG-' + (i + 1) + ' 隔離', 'sg-iso-' + i, '隔離', 'sgiso' + i, 'sg-noop-' + i, '通常', 'sgok' + i);
  sg += '</div></div>' + MOT('ГЦН-2 電動機・ドレン', '32-61', 'ГЦН-2', 'm2', 1) + '</div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('2 次 Na 純化・予熱', '32-21') + strip('32-22', '酸素 濃度 (最大)', 'o2s', 0, 20, 'ppm', rzH(50)) + '<div class="pps-cells winb">';
  for (i = 1; i <= 3; i++) sg += cell('トラップ ' + i, 'ct-on-' + i, '運転', 'cton' + i, 'ct-off-' + i, '停止', 'ctoff' + i, 'ctf' + i, 't/h', 1);
  sg += cell('2 次 予熱', 'heat-sec-on', '入', 'hsOn', 'heat-sec-off', '切', 'hsOff') + '</div></div>';
  sg += '<div class="panel fix">' + ttl('脱気器', '36-01') + strip('36-02', '水位', 'daL', 0, 3.2, 'm', rzL(16) + rzH(90)) + strip('36-03', '圧力', 'daP', 0, 1, 'MPa', rzL(20)) + strip('36-04', '水位調整弁', 'daLv', 0, 100, '%') + '</div>';
  sg += '<div class="panel grow">' + ttl('主給水', '37-01', '<span style="margin-left:auto" class="lab"><span class="num" data-bv="fpN">3</span> 台 運転</span>') +
    '<div class="pps-cells winb">' + cell('給水ポンプ', 'fp-up', '起動', 'fpUpO', 'fp-dn', '停止', 'fpDnO', 'fwT', 't/h', 1) + cell('給水制御', 'fw-auto', '自動', 'fwA', 'fw-man', '手動', 'fwM') + '</div>' +
    strip('37-05', '給水 流量', 'fwF', 0, 3600, 't/h') + strip('37-06', '給水調節弁', 'fwV', 0, 100, '%') + strip('37-02', '給水 温度', 'fwTemp', 0, 300, '℃') + strip('37-03', '主蒸気 圧力', 'stP', 0, 18, 'MPa', rzH(85)) + strip('37-04', '主蒸気 温度', 'stT', 0, 550, '℃', rzH(93)) +
    '<div class="marow3" style="justify-content:flex-start"><div class="ma" data-ma="b7fw"></div></div></div></div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('2 次系 模式図', '32-40') + '<div class="tsmimic"></div></div>' + rec('b7trS', '32-41', [['IHX 出口 (2 次)', '#b8321f'], ['主蒸気 圧力', '#2d7a36'], ['給水 流量', '#8a5a14'], ['脱気器 水位', '#27407e']]) + '</div>';
  sg += '</div></div>';

  var HWCP = '<div class="panel fix">' + ttl('ホットウェル・復水ポンプ', '56-01') + strip('56-02', 'ホットウェル', 'hwL', -400, 400, 'mm', rzL(15) + rzH(85)) + '<div class="pps-cells winb">';
  for (i = 1; i <= 3; i++) HWCP += cell('CP-' + i, 'cp-start-' + i, '起動', 'cp' + i + 'On', 'cp-stop-' + i, '停止', 'cp' + i + 'Off', i === 1 ? 'cpF' : null, 't/h', 1);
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
  tb += cell('空気抽出器', 'vp-start', '起動', 'vpOn', 'vp-stop', '停止', 'vpOff', null, null, 1) + cell('真空破壊弁', 'vb-open', '開', 'vbO', 'vb-close', '閉', 'vbC') + '</div></div>';
  tb += POL;
  tb += rec('b7trT', '55-21', [['回転数', '#b8321f'], ['復水器真空', '#27407e'], ['振動', '#2d7a36'], ['出力', '#8a5a14']]) + '</div>';
  tb += '</div></div>';

  /* 古い中身を置き換える (古い更新処理は外れた要素を書くだけで害はない) */
  $('priTab').innerHTML = pri; $('sgTab').innerHTML = sg; $('tbTab').innerHTML = tb;
  ['priTab', 'sgTab', 'tbTab'].forEach(function (id) { $(id).style.padding = '0'; });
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
    var r = fc.act(a); if (r !== null && r !== undefined) return r;
    if ((m = /^p1-(start|stop)-(\d)$/.exec(a))) { m[1] === 'start' ? sim.pumpStart(+m[2]) : sim.pumpStop(+m[2]); return true; }
    if ((m = /^p2-(start|stop)-(\d)$/.exec(a))) { m[1] === 'start' ? sim.pump2Start(+m[2]) : sim.pump2Stop(+m[2]); return true; }
    if ((m = /^pony-(on|off)-(\d)$/.exec(a))) { sim.pony(+m[2], m[1] === 'on'); return true; }
    if ((m = /^ahx-(on|off)-(\d)$/.exec(a))) { sim.ahxSet(+m[2], m[1] === 'on'); return true; }
    if ((m = /^ct-(on|off)-(\d)$/.exec(a))) { M.ct[+m[2]].on = m[1] === 'on'; return true; }
    if ((m = /^sg-iso-(\d)$/.exec(a))) { if (!g.sgIsolated[+m[1]]) sim.sgIsolate(+m[1]); return true; }
    if (/^sg-noop/.test(a)) return true;
    if (a === 'heat-pri-on') { M.heat.pri = true; return true; } if (a === 'heat-pri-off') { M.heat.pri = false; return true; }
    if (a === 'heat-sec-on') { M.heat.sec = true; return true; } if (a === 'heat-sec-off') { M.heat.sec = false; return true; }
    if (a === 'ar-sup-open') { M.ar.sup = true; return true; } if (a === 'ar-sup-close') { M.ar.sup = false; return true; }
    if (a === 'ar-vent-open') { M.ar.vent = true; return true; } if (a === 'ar-vent-close') { M.ar.vent = false; return true; }
    if (a === 'fp-up') { sim.feedPumps(sim.feedOn + 1); return true; } if (a === 'fp-dn') { sim.feedPumps(sim.feedOn - 1); return true; }
    if (a === 'fw-auto') { sim.setFeedAuto(true); return true; } if (a === 'fw-man') { sim.setFeedAuto(false); return true; }
    if (a === 'by-auto') { sim.setBypassAuto(true); return true; } if (a === 'by-man') { sim.setBypassAuto(false); return true; }
    if (a === 'lube-start') { M.lube.run = true; return true; } if (a === 'lube-stop') { if (g.rpm > 10 || M.tgRpm > 0.5) return '回転中は止められない'; M.lube.run = false; return true; }
    if (a === 'ehc-start') { M.ehc.run = true; return true; } if (a === 'ehc-stop') { M.ehc.run = false; return true; }
    if (a === 'tdrain-open') { M.drainOpen = true; return true; } if (a === 'tdrain-close') { M.drainOpen = false; return true; }
    if (a === 'auxst-open') { M.auxSt = true; return true; } if (a === 'auxst-close') { M.auxSt = false; return true; }
    if (a === 'gland-start') { if (!M.auxSt) return '補助蒸気が閉じている'; M.gland.run = true; return true; } if (a === 'gland-stop') { M.gland.run = false; return true; }
    if (a === 'tgear-on') { if (!M.lube.run) return '潤滑油ポンプが止まっている'; M.tgear = true; return true; } if (a === 'tgear-off') { M.tgear = false; return true; }
    if ((m = /^hold-(\d+)$/.exec(a))) { M.hold = +m[1]; return true; }
    if ((m = /^rate-(\d)$/.exec(a))) { M.rate = +m[1]; return true; }
    if (a === 'tg-trip') { sim.tgTrip('手動'); return true; } if (a === 'tg-reset') { sim.tgReset(); return true; }
    if (a === 'avr-on') { M.avr = true; return true; } if (a === 'avr-off') { if (g.brk) return '並列中は切れない'; M.avr = false; return true; }
    if (a === 'brk-open') { sim.breaker(false); return true; } if (a === 'brk-close') { if (!M.avr) return '励磁が入っていない'; sim.breaker(true); return true; }
    return null;
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.b7v [data-bact]'); if (!b) return;
    var r = act(b.dataset.bact); if (typeof r === 'string') note(r);
    render();
  });

  /* ---------------- 記録計 (2号機と同じ多軸目盛) ---------------- */
  var SPAN = 600, hist = [];
  function tlab(v, d) { var a = Math.abs(v); var t = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(d || 0); return (v < 0 ? '−' : '') + t; }
  function drawTrend(cv, series) {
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
  var TR = {
    b7trP: [P(300, 650, '℃', '#b8321f', function (p) { return p.tOut; }), P(300, 650, '℃', '#27407e', function (p) { return p.tIn; }), P(0, 120, '%', '#2d7a36', function (p) { return p.flow; }), P(-400, 400, 'mm', '#8a5a14', function (p) { return p.naL; })],
    b7trS: [P(300, 650, '℃', '#b8321f', function (p) { return p.sH; }), P(0, 18, 'MPa', '#2d7a36', function (p) { return p.stP; }, 1), P(0, 3600, 't/h', '#8a5a14', function (p) { return p.fw; }), P(0, 3.2, 'm', '#27407e', function (p) { return p.daL; }, 1)],
    b7trT: [P(0, 3600, 'rpm', '#b8321f', function (p) { return p.rpm; }), P(0, 100, 'kPa', '#27407e', function (p) { return p.vac; }), P(0, 10, 'mm/s', '#2d7a36', function (p) { return p.vib; }), P(0, 1000, 'MW', '#8a5a14', function (p) { return p.mw; })]
  };

  /* ---------------- 表示 ---------------- */
  function vis(id) { var e = $(id); return e && e.style.display !== 'none'; }
  function render() {
    var sim = S(); if (!sim) return; var g = sim.getState(), f = fc.state;
    var tab = vis('priTab') ? 'priTab' : vis('sgTab') ? 'sgTab' : vis('tbTab') ? 'tbTab' : null; if (!tab) return;
    var root = $(tab);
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
      V['sH' + j] = fmt(g.secHot[j]); V['sC' + j] = fmt(g.secCold[j]); V['qL' + j] = fmt(g.qLoop[j]); V['h2' + j] = fmt(g.h2Sg[j], 2); V['qS' + j] = fmt(g.qSgLoop[j]);
      var r1 = g.pumpRpm[j] / 970, r2 = g.pump2Rpm[j] / 1000;
      V['m1A' + j] = fmt(g.pumpOn[j] ? 120 + 380 * r1 * r1 * r1 : 0); V['m1B' + j] = fmt(30 + (g.pumpOn[j] ? 25 * r1 : 0));
      V['m2A' + j] = fmt(g.pump2On[j] ? 90 + 260 * r2 * r2 * r2 : 0); V['m2B' + j] = fmt(30 + (g.pump2On[j] ? 22 * r2 : 0)); V['m2D' + j] = fmt(M.drain.sec[j]); V['sw' + j] = fmt(g.sgWater[j] * 100);
      V['cw' + (j + 1) + 'f'] = f.cond.cw[j].run ? '58' : '0';
    }
    var NUM = {
      priF: g.flowFrac * 100, tIn: g.tIn, tOut: g.tOut, tCore: g.tCoreOut, naL: g.naLevelMm, cgP: g.coverGasMPa * 1000, cgP2: g.coverGasMPa * 1000,
      o2p: M.ct[0].o2, ptp: 110 + M.ct[0].o2 * 7, drT: M.drain.tank, o2s: o2s, daL: f.da.level, daP: f.da.press, daLv: f.da.lvValve * 100,
      fwTemp: sim.feedT(), fwF: g.feedFlow * 3.6, fwV: g.feedValve * 100, stP: g.steamP, stT: g.steamT, vib: M.vib, dexp: M.dexp, brgT: M.brgT, metT: M.metT, stF: g.steamFlow * 3.6, tvP: g.tv * 100, vac: g.vacuum, nP: g.powerFrac * 100, tF: g.tFuel, dH: (g.decayFrac || 0) * 2100, hwL: f.hw.level, byP: g.bypass * 100, byF: g.bypass * 0.6 * 876 * 3.6 * Math.max(g.steamP, 0) / 13.7, cst: (f.cst[0] + f.cst[1]) * 50, dwTank: f.dw.tank * 100, secCond: f.secCond
    };
    [].forEach.call(root.querySelectorAll('[data-bv]'), function (el) { var k = el.dataset.bv; if (k in V && el.textContent !== String(V[k])) el.textContent = V[k]; });
    [].forEach.call(root.querySelectorAll('[data-bm]'), function (el) { var k = el.dataset.bm; if (k in NUM) el.style.left = clamp((NUM[k] - +el.dataset.lo) / (+el.dataset.hi - +el.dataset.lo) * 100, 0, 100).toFixed(1) + '%'; });
    var O = {
      fpUpO: g.feedOn > 0, fpDnO: g.feedOn === 0, fwA: sim.feedAuto, fwM: !sim.feedAuto, byA: !!sim.bypassAuto, byM: !sim.bypassAuto,
      hpOn: M.heat.pri, hpOff: !M.heat.pri, hsOn: M.heat.sec, hsOff: !M.heat.sec, arsO: M.ar.sup, arsC: !M.ar.sup, arvO: M.ar.vent, arvC: !M.ar.vent,
      lubeOn: M.lube.run, lubeOff: !M.lube.run, ehcOn: M.ehc.run, ehcOff: !M.ehc.run, drnO: M.drainOpen, drnC: !M.drainOpen, auxO: M.auxSt, auxC: !M.auxSt,
      glOn: M.gland.run, glOff: !M.gland.run, tgOn: M.tgear, tgOff: !M.tgear, h1000: M.hold === 1000, h2000: M.hold === 2000, h3000: M.hold === 3000,
      r1: M.rate === 1, r2: M.rate === 2, r3: M.rate === 3, tgTr: g.tgTripped, avrOn: M.avr, avrOff: !M.avr, brkOn: g.brk, brkOff: !g.brk,
      vpOn: f.cond.vp, vpOff: !f.cond.vp, pol0u: f.pol[0].use, pol0r: f.pol[0].regen > 0, pol1u: f.pol[1].use, pol1r: f.pol[1].regen > 0, dwOn: f.dw.run, dwOff: !f.dw.run && !(f.dw.regen > 0), dwRg: f.dw.regen > 0, mu1On: f.mu[0].run, mu1Off: !f.mu[0].run, mu2On: f.mu[1].run, mu2Off: !f.mu[1].run, vbO: f.cond.vbOpen, vbC: !f.cond.vbOpen
    };
    for (j = 0; j < 4; j++) { O['cton' + j] = M.ct[j].on; O['ctoff' + j] = !M.ct[j].on; }
    for (j = 0; j < 3; j++) {
      O['p1on' + j] = g.pumpOn[j]; O['p1off' + j] = !g.pumpOn[j]; O['pnon' + j] = !!sim.ponyOn[j]; O['pnoff' + j] = !sim.ponyOn[j];
      O['p2on' + j] = g.pump2On[j]; O['p2off' + j] = !g.pump2On[j]; O['sgiso' + j] = g.sgIsolated[j]; O['sgok' + j] = !g.sgIsolated[j];
      O['cw' + (j + 1) + 'On'] = f.cond.cw[j].run; O['cw' + (j + 1) + 'Off'] = !f.cond.cw[j].run; O['cp' + (j + 1) + 'On'] = f.cp[j].run; O['cp' + (j + 1) + 'Off'] = !f.cp[j].run;
    }
    for (j = 0; j < 2; j++) { O['ahxon' + j] = g.ahx[j]; O['ahxoff' + j] = !g.ahx[j]; }
    [].forEach.call(root.querySelectorAll('[data-bo]'), function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); });
    if (tab === 'tbTab' && window.PPDial) {
      PPDial.set('b7dHz', g.brk ? 50 : g.rpm / 60); PPDial.set('b7dKv', M.avr && g.rpm > 2800 ? 24 : 0); PPDial.set('b7dMW', g.elecMW);
      var nd = $('b7syncN'); if (nd) nd.setAttribute('transform', 'rotate(' + (g.brk ? 0 : M.phase).toFixed(1) + ' 50 50)');
    }
    if (window.B7TurbMimic) B7TurbMimic.update(g); if (window.B7NaMimic) B7NaMimic.update(g);
    var cv = root.querySelector('canvas'); if (cv) drawTrend(cv, TR[cv.id]);
  }

  var last = performance.now(), lastSimT = null;
  setInterval(function () {
    var sim = S(); if (!sim) return; var g = sim.getState();
    var dt = lastSimT == null ? 0 : clamp(g.t - lastSimT, 0, 30); lastSimT = g.t;
    if (dt > 0) step(dt);
    if (!hist.length || g.t - hist[hist.length - 1].t >= 1) {
      hist.push({ t: g.t, tOut: g.tOut, tIn: g.tIn, flow: g.flowFrac * 100, naL: g.naLevelMm, sH: Math.max.apply(null, g.secHot), stP: g.steamP, fw: g.feedFlow * 3.6,
        daL: fc.state.da.level, rpm: g.rpm, vac: g.vacuum, vib: M.vib, mw: g.elecMW });
      if (hist.length > SPAN + 10) hist.shift();
    }
    render();
  }, 250);
  window.__b7bop = { fc: fc, M: M, act: act };
})();
