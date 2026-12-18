/* 9号機 VVER-1200 操作盤 (engine-vver1200.js を駆動する) */
(function () {
  'use strict';
  var E = window.PowerPlantSimVVER1200;
  var $ = function (id) { return document.getElementById(id); };
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return q && /^(rated|hotStandby|hotZero|cold)$/.test(q) ? q : 'rated'; })(), sim = E.createSimulator(icId), rate = 1, simT = 0, hist = [];
  function fmt(v, d) { return (isFinite(v) ? v : 0).toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function hms(t) { t = Math.floor(t || 0); return [t / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':'); }
  function avg(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
  window.vverSim = function () { return sim; };
  window.vverFmt = fmt; window.vverHms = hms;

  // ---------------- 指示
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 104, 1],
    ['21-11', '炉入口 温度', '℃', 260, 340, function (g) { return g.tIn; }, null, 1],
    ['21-12', '炉出口 温度', '℃', 260, 340, function (g) { return g.tOut; }, 330, 1],
    ['33-11', '1 次 圧力', 'MPa', 12, 18, function (g) { return g.p1; }, 16.8, 2],
    ['33-12', '加圧器 水位', '%', 0, 100, function (g) { return g.pzrLevel * 100; }, 80, 0],
    ['41-11', '主蒸気 圧力', 'MPa', 4, 8, function (g) { return g.steamP; }, 7.3, 2],
    ['36-11', 'SG 水位 (平均)', 'm', -1.5, 1.5, function (g) { return avg(g.sgLevel); }, 0.5, 2],
    ['51-11', '電気出力', 'MW', 0, 1300, function (g) { return g.elecMW; }, null, 0]
  ];
  var stripEls = [];
  STRIPS.forEach(function (s) {
    var row = document.createElement('div'); row.className = 'strip';
    var rz = s[6] != null ? '<div class="rz" style="left:' + ((s[6] - s[3]) / (s[4] - s[3]) * 100) + '%;right:0"></div>' : '';
    row.innerHTML = '<span class="tg">' + s[0] + '</span><span class="lb">' + s[1] + '</span><div class="scale">' + rz + '<div class="ptr"></div></div><div class="dwin num"><span>0</span><small>' + s[2] + '</small></div>';
    $('strips').appendChild(row); stripEls.push({ ptr: row.querySelector('.ptr'), val: row.querySelector('.dwin span') });
  });

  // ---------------- 警報
  var ALARMS = [
    ['N_HI', '出力 高'], ['PERIOD', '周期 短'], ['P1_HI', '1次圧 高'], ['P1_LO', '1次圧 低'],
    ['PZR_LVL_HI', '加圧器水位 高'], ['PZR_LVL_LO', '加圧器水位 低'], ['SUBCOOL_LO', 'サブクール 低'], ['FLOW_LO', '1次流量 低'],
    ['SG_LVL_LO', 'SG 水位 低'], ['SG_LVL_HI', 'SG 水位 高'], ['STEAM_P_HI', '主蒸気圧 高'], ['STEAM_P_LO', '主蒸気圧 低'],
    ['PRV', '加圧器 安全弁'], ['SV', 'SG 安全弁'], ['BRU_A', 'БРУ-А 開'], ['BRU_K', 'БРУ-К 開'],
    ['GR10_LO', '第10群 下限'], ['BORON_LO', 'ホウ酸 低'], ['PZ2', 'ПЗ-2 引抜阻止'], ['PZ1', 'ПЗ-1'],
    ['UPZ', 'УПЗ 作動'], ['TG_TRIP', 'TG トリップ'], ['HPI', '高圧注入'], ['AZ', 'АЗ 作動']
  ];
  var HEAVY = { AZ: 1, PZ1: 1, UPZ: 1, PERIOD: 1, P1_LO: 1, PRV: 1, HPI: 1, SUBCOOL_LO: 1 };
  var almEls = {}, acked = {}, testUntil = 0;
  ALARMS.forEach(function (a) { var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d; });
  $('almAck').onclick = function () { var g = sim.getState(); for (var k in almEls) if (g.alarms[k]) acked[k] = 1; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- ポンプ
  var pEls = [];
  for (var i = 0; i < 4; i++) (function (i) {
    var r = document.createElement('div'); r.className = 'pumprow'; r.style.gridTemplateColumns = '54px 12px 40px 40px 1fr';
    r.innerHTML = '<span class="nm">ГЦН-' + (i + 1) + '</span><span class="lamp"></span><button class="grn">起動</button><button>停止</button><div class="dwin num"><span>0</span><small>rpm</small></div>';
    var b = r.querySelectorAll('button'); b[0].onclick = function () { sim.pumpStart(i); }; b[1].onclick = function () { sim.pumpStop(i); };
    $('pOps').appendChild(r); pEls.push({ lamp: r.querySelector('.lamp'), val: r.querySelector('.dwin span') });
  })(i);

  // ---------------- 操作 (data-a)
  var ACT = {
    psDn5: function (s) { s.setPowerSet(s.powerSet - 0.05); }, psDn: function (s) { s.setPowerSet(s.powerSet - 0.01); },
    psUp: function (s) { s.setPowerSet(Math.max(s.powerSet, 0.01) + 0.01); }, psUp5: function (s) { s.setPowerSet(Math.max(s.powerSet, 0.01) + 0.05); },
    rr: function (s, b) { s.setRampRate(+b.dataset.v); document.querySelectorAll('[data-a="rr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    armOn: function (s) { s.setArm(true); }, armOff: function (s) { s.setArm(false); },
    armN: function (s) { s.setArmMode('N'); }, armT: function (s) { s.setArmMode('T'); },
    g10In: function (s) { s.rodMove(9, -1); }, g10Out: function (s) { s.rodMove(9, 1); }, g10Stop: function (s) { s.rodMove(9, 0); },
    seqOut: function (s) { s.rodSeq(1); }, seqIn: function (s) { s.rodSeq(-1); },
    gIn: function (s, b) { s.rodMove(+b.dataset.i, -1); }, gOut: function (s, b) { s.rodMove(+b.dataset.i, 1); }, gStop: function (s, b) { s.rodMove(+b.dataset.i, 0); },
    dil: function (s) { s.setMakeup('dilute', s.boronRate || undefined); }, bor: function (s) { s.setMakeup('borate', s.boronRate || undefined); }, mkOff: function (s) { s.setMakeup('off'); },
    mkr: function (s, b) { var m = s.makeup; s.boronRate = +b.dataset.v; if (m !== 'off') s.setMakeup(m, +b.dataset.v); document.querySelectorAll('[data-a="mkr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    fpDn: function (s) { s.setFeedPumps(s.feedPumps - 1); }, fpUp: function (s) { s.setFeedPumps(s.feedPumps + 1); },
    fwA: function (s) { s.setFeedAuto(true); }, fwM: function (s) { s.setFeedAuto(false); },
    auxOn: function (s) { s.setAuxFeed(true); }, auxOff: function (s) { s.setAuxFeed(false); },
    bkA: function (s) { s.setBruKAuto(true); }, bkM: function (s) { s.setBruK(s.bruK); },
    bkDn: function (s) { s.setBruK(s.bruK - 0.05); }, bkUp: function (s) { s.setBruK(s.bruK + 0.05); },
    baA: function (s) { s.setBruAAuto(true); }, baDn: function (s, b) { var k = +b.dataset.i; s.setBruA(k, s.bruA[k] - 0.2); }, baUp: function (s, b) { var k = +b.dataset.i; s.setBruA(k, s.bruA[k] + 0.2); },
    msOpen: function (s, b) { s.setMsiv(+b.dataset.i, true); }, msClose: function (s, b) { s.setMsiv(+b.dataset.i, false); },
    cwOn: function (s) { s.setCW(true); }, cwOff: function (s) { s.setCW(false); },
    tgReset: function (s) { s.tgReset(); }, tgTrip: function (s) { s.tgTrip('手動'); },
    spd0: function (s) { s.setSpeedTarget(0); }, spd3000: function (s) { s.setSpeedTarget(3000); }, spd1500: function (s) { s.setSpeedTarget(1500); },
    acDn: function (s) { s.setAccel(s.accel - 1); }, acUp: function (s) { s.setAccel(s.accel + 1); },
    cbOn: function (s) { s.breaker(true); }, cbOff: function (s) { s.breaker(false); },
    ldDn: function (s) { s.setLoad(s.loadSet - 10); }, ldUp: function (s) { s.setLoad(s.loadSet + 10); },
    ldDn50: function (s) { s.setLoad(s.loadSet - 50); }, ldUp50: function (s) { s.setLoad(s.loadSet + 50); },
    lrDn: function (s) { s.setLoadRate(s.loadRate - 1); }, lrUp: function (s) { s.setLoadRate(s.loadRate + 1); },
    azRst: function (s) { s.resetAZ(); }, upz: function (s) { s.doUPZ('手動'); }, upzRst: function (s) { s.resetUPZ(); },
    pzA: function (s) { s.setPzrAuto(true); }, pzM: function (s) { s.setPzrAuto(false); },
    htDn: function (s) { s.setPzrHeater(s.pzrHeater - 0.1); }, htUp: function (s) { s.setPzrHeater(s.pzrHeater + 0.1); },
    spDn: function (s) { s.setPzrSpray(s.pzrSpray - 0.1); }, spUp: function (s) { s.setPzrSpray(s.pzrSpray + 0.1); },
    lvA: function (s) { s.setPzrLvlAuto(true); }, chDn: function (s) { s.setCharging(s.charging - 0.1); }, chUp: function (s) { s.setCharging(s.charging + 0.1); },
    spotOn: function (s) { s.setSpot(true); }, spotOff: function (s) { s.setSpot(false); },
    rhrOn: function (s) { s.setRhr(true); }, rhrOff: function (s) { s.setRhr(false); },
    geIsoOn: function (s) { s.setGeIso(true); }, geIsoOff: function (s) { s.setGeIso(false); },
    fvDn: function (s, b) { var k = +b.dataset.i; s.setFeedValve(k, s.feedValve[k] - 0.05); }, fvUp: function (s, b) { var k = +b.dataset.i; s.setFeedValve(k, s.feedValve[k] + 0.05); },
    pStart: function (s, b) { s.pumpStart(+b.dataset.i); }, pStop: function (s, b) { s.pumpStop(+b.dataset.i); }
  };
  window.vverAct = ACT;
  document.getElementById('board').addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](sim, b); });
  $('azCover').onclick = function () { $('azCover').classList.add('open'); $('azBtn').hidden = false; setTimeout(function () { $('azCover').classList.remove('open'); $('azBtn').hidden = true; }, 8000); };
  $('azBtn').onclick = function () { sim.tripAZ('手動'); };

  // ---------------- 設定・模擬速度・タブ
  $('setBtn').onclick = function () { $('setPop').hidden = !$('setPop').hidden; };
  Array.prototype.forEach.call(document.querySelectorAll('.icbtn'), function (b) {
    b.onclick = function () { icId = b.dataset.ic; sim = E.createSimulator(icId); hist = []; simT = 0; acked = {}; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.rateBtn'), function (b) {
    b.onclick = function () { rate = +b.dataset.r; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  var VIEWS = ['main', 'nis', 'pri', 'sg', 'tb', 'saf', 'rec', 'sys'];
  Array.prototype.forEach.call(document.querySelectorAll('#tabs .tabbtn'), function (b) {
    b.onclick = function () {
      document.querySelectorAll('#tabs .tabbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
      VIEWS.forEach(function (v) { $(v + 'Tab').style.display = v === b.dataset.view ? '' : 'none'; });
    };
  });

  // ---------------- 炉心図 (六角格子 163 体: 中心から 7 リング + 外周 36 体)
  var cm = $('coreMap'), cx = cm.getContext('2d'), fa = [];
  (function () {
    var all = [];
    for (var q = -8; q <= 8; q++) for (var r = -8; r <= 8; r++) { var s = -q - r; if (Math.abs(s) > 8) continue; var x = q + r / 2, y = r * 0.866; all.push({ x: x, y: y, d: Math.sqrt(x * x + y * y) }); }
    all.sort(function (a, b) { return a.d - b.d; }); fa = all.slice(0, 163);
    var gi = 0; fa.forEach(function (f, k) { f.rod = (k % 4 === 1 && gi < 121) ? (gi++ % 12) : -1; });   // 制御棒の入る集合体 (配置は推定)
  })();
  function drawCore(g) {
    var w = cm.width, h = cm.height; cx.fillStyle = '#565b54'; cx.fillRect(0, 0, w, h);
    var sc = 11.5, R = sc * 0.55;
    fa.forEach(function (f) {
      var p = (1.12 - 0.5 * Math.pow(f.d / 7.5, 2)) * g.powerFrac;
      cx.fillStyle = p > 0.95 ? '#c25e1e' : p > 0.75 ? '#cf8433' : p > 0.4 ? '#c9b458' : p > 0.05 ? '#8b957f' : '#6d7a86';
      var X = w / 2 + f.x * sc, Y = h / 2 + f.y * sc;
      cx.beginPath(); for (var k = 0; k < 6; k++) { var an = Math.PI / 6 + k * Math.PI / 3; cx.lineTo(X + R * Math.cos(an), Y + R * Math.sin(an)); } cx.closePath(); cx.fill();
      if (f.rod >= 0) { var ins = 1 - g.rod[f.rod]; if (ins > 0.02) { cx.fillStyle = f.rod === 9 ? '#2e6fb8' : '#1b1d1b'; cx.beginPath(); cx.arc(X, Y, 2 + 2 * ins, 0, 6.3); cx.fill(); } }
    });
  }
  var rc = $('rec'), rx = rc.getContext('2d');
  function drawRec() {
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 260) / 80; }], ['#2e7d32', function (p) { return (p.p - 4) / 4; }]].forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke();
    });
  }

  function render() {
    var g = sim.getState();
    $('hMWe').textContent = fmt(g.elecMW); $('hMWt').textContent = fmt(g.thermalMW); $('hSet').textContent = fmt(g.powerSet * 100, 1); $('hClock').textContent = hms(simT);
    $('tabStat').textContent = '1次 ' + fmt(g.tIn, 1) + '/' + fmt(g.tOut, 1) + ' ℃ ' + fmt(g.p1, 2) + ' MPa  主蒸気 ' + fmt(g.steamP, 2) + ' MPa  АРМ ' + (g.armOn ? g.armMode : '切');
    $('wPow').textContent = fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 5 : 1);
    $('wPer').textContent = Math.abs(g.period) > 9999 ? '∞' : fmt(g.period, 0);
    $('wRho').textContent = fmt(g.rhoPcm.total, 1); $('wB').textContent = fmt(g.boron, 2);
    $('barG19').style.width = (avg(g.rod.slice(0, 9)) * 100) + '%'; $('barG10').style.width = (g.rod[9] * 100) + '%';
    $('barG1112').style.width = (avg(g.rod.slice(10)) * 100) + '%'; $('barXe').style.width = Math.min(100, g.xeRel / 2.5 * 100) + '%';
    STRIPS.forEach(function (s, i) { var v = s[5](g); stripEls[i].ptr.style.left = Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)) + '%'; stripEls[i].val.textContent = fmt(v, s[7]); });
    var test = Date.now() < testUntil, blink = (Date.now() / 500 | 0) % 2;
    for (var k in almEls) { var on = test || g.alarms[k]; if (!g.alarms[k]) delete acked[k]; var e = almEls[k]; e.className = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') : ''); if (on && !acked[k] && !test && blink) e.className = 'atile'; }
    g.pumpOn.forEach(function (o, i) { pEls[i].lamp.className = 'lamp ' + (o ? 'r' : 'g'); pEls[i].val.textContent = fmt(g.pumpRpm[i]); });
    $('wPs').textContent = fmt(g.powerSet * 100, 1);
    $('bArmOn').classList.toggle('on', g.armOn); $('bArmOff').classList.toggle('on', !g.armOn);
    $('bArmN').classList.toggle('on', g.armMode === 'N'); $('bArmT').classList.toggle('on', g.armMode === 'T');
    $('bDil').classList.toggle('on', g.makeup === 'dilute'); $('bBor').classList.toggle('on', g.makeup === 'borate'); $('bMkOff').classList.toggle('on', g.makeup === 'off');
    $('wFp').textContent = g.feedPumps; $('bFwA').classList.toggle('on', g.feedAuto); $('bFwM').classList.toggle('on', !g.feedAuto);
    $('bBkA').classList.toggle('on', g.bruKAuto); $('bBkM').classList.toggle('on', !g.bruKAuto); $('wBk').firstChild.nodeValue = fmt(g.bruK * 100);
    $('tgLamp').className = 'lamp ' + (g.tgTripped ? 'g' : 'r'); $('cbLamp').className = 'lamp ' + (g.brk ? 'r' : 'g');
    $('wRpm').textContent = fmt(g.rpm) + ' rpm'; $('wLd').textContent = fmt(g.loadSet);
    $('bPzA').classList.toggle('on', g.pzrAuto); $('bPzM').classList.toggle('on', !g.pzrAuto); $('wP1').textContent = fmt(g.p1, 2);
    $('spotLamp').className = 'lamp ' + (g.spot ? 'r' : 'g'); $('rhrLamp').className = 'lamp ' + (g.rhrOn ? 'r' : 'g');
    $('evlog').innerHTML = g.events.slice(-5).reverse().map(function (ev) { return hms(ev.t) + ' ' + ev.msg; }).join('<br>');
    if ($('mainTab').style.display !== 'none') { drawCore(g); drawRec(); }
  }
  var acc = 0, last = performance.now();
  function loop(now) {
    var dt = Math.min(0.5, (now - last) / 1000); last = now;
    if (rate > 0) { sim.step(dt, rate); simT += dt * rate; acc += dt * rate; if (acc >= 2) { acc = 0; var g = sim.getState(); hist.push({ n: g.powerFrac * 100, t: g.tOut, p: g.steamP }); if (hist.length > 300) hist.shift(); } }
    render(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

/* ---------------- 他の画面 (表示値の行 + 操作) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.vverSim(); }, fmt = window.vverFmt, hms = window.vverHms;
  var PANELS = [];
  function panel(box, title, tag, rows, ops, note) {
    var p = document.createElement('div'); p.className = 'panel';
    var h = '<div class="phead"><span class="t">' + title + '</span><span class="tagno">' + tag + '</span></div>';
    rows.forEach(function (r) { h += '<div class="vgrid"><span class="lbl">' + r[0] + '</span><div class="dwin num"><span>0</span></div></div>'; });
    if (ops) h += '<div class="phead" style="margin-top:8px"><span class="t">操作</span></div>' + ops;
    if (note) h += '<div class="lbl" style="white-space:normal;line-height:15px;margin-top:8px">' + note + '</div>';
    p.innerHTML = h; $(box).appendChild(p);
    PANELS.push({ tab: box, rows: rows, v: p.querySelectorAll('.dwin span') });
  }
  function btn2(a, i, l1, l2, c1) { return '<button data-a="' + a[0] + '" data-i="' + i + '"' + (c1 ? ' class="grn"' : '') + '>' + l1 + '</button><button data-a="' + a[1] + '" data-i="' + i + '">' + l2 + '</button>'; }

  // 1 次系
  for (var L = 0; L < 2; L++) (function (L) {
    var a = L * 2, b = a + 1;
    panel('priCols', 'ループ ' + (a + 1) + '・' + (b + 1), '31-2' + (L + 1), [
      ['ГЦН-' + (a + 1) + ' 回転数 rpm', function (g) { return fmt(g.pumpRpm[a]); }], ['ГЦН-' + (b + 1) + ' 回転数 rpm', function (g) { return fmt(g.pumpRpm[b]); }],
      ['SG-' + (a + 1) + ' 伝熱 MW', function (g) { return fmt(g.qSg[a]); }], ['SG-' + (b + 1) + ' 伝熱 MW', function (g) { return fmt(g.qSg[b]); }],
      ['炉入口 ℃', function (g) { return fmt(g.tIn, 1); }], ['炉出口 ℃', function (g) { return fmt(g.tOut, 1); }]],
      '<div class="row" style="margin-bottom:5px"><span class="lbl">ГЦН-' + (a + 1) + '</span>' + btn2(['pStart', 'pStop'], a, '起動', '停止', 1) + '</div>' +
      '<div class="row"><span class="lbl">ГЦН-' + (b + 1) + '</span>' + btn2(['pStart', 'pStop'], b, '起動', '停止', 1) + '</div>',
      L === 0 ? '4 ループ、各ループに ГЦН 1 台と横置き SG 1 基。出力 67% 超で ГЦН が 1 台止まると УПЗ が働く (推定)。' : '出力運転中 (5% 超) は ГЦН を起動できない (推定)。');
  })(L);
  panel('priCols', '炉心・加圧器', '33-21', [
    ['燃料 平均 ℃', function (g) { return fmt(g.tFuel); }], ['冷却材 平均 ℃', function (g) { return fmt(g.tCool, 1); }], ['炉出口 サブクール ℃', function (g) { return fmt(g.subcool, 1); }],
    ['1 次 流量 %', function (g) { return fmt(g.flowFrac * 100, 1); }], ['1 次 圧力 MPa', function (g) { return fmt(g.p1, 2); }], ['加圧器 水位 %', function (g) { return fmt(g.pzrLevel * 100, 0); }],
    ['ヒータ / スプレイ %', function (g) { return fmt(g.pzrHeater * 100) + ' / ' + fmt(g.pzrSpray * 100); }], ['充てん %', function (g) { return fmt(g.charging * 100); }],
    ['余熱除去', function (g) { return g.rhrOn ? '運転' : '停止'; }]],
    '<div class="row" style="margin-bottom:5px"><span class="lbl">圧力</span><button data-a="pzA" class="grn">自動</button><button data-a="pzM">手動</button><button data-a="htDn">ヒータ −</button><button data-a="htUp">＋</button><button data-a="spDn">スプレイ −</button><button data-a="spUp">＋</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">水位</span><button data-a="lvA" class="grn">自動</button><button data-a="chDn">充てん −</button><button data-a="chUp">＋</button></div><div class="row"><span class="lbl">余熱除去</span><button data-a="rhrOn" class="grn">入</button><button data-a="rhrOff">切</button></div>',
    '加圧器水位は零出力 45% → 定格 56% のプログラム水位 (推定)。加圧器 安全弁 18.0 MPa (推定)。');

  // SG・給水
  for (var k = 0; k < 4; k++) (function (k) {
    panel('sgCols', 'SG-' + (k + 1) + ' (横置き ПГВ)', '36-2' + (k + 1), [
      ['水位 (公称から) m', function (g) { return fmt(g.sgLevel[k], 2); }], ['伝熱 MW', function (g) { return fmt(g.qSg[k]); }],
      ['給水弁 開度 %', function (g) { return fmt(g.feedValve[k] * 100, 0); }], ['蒸気圧 MPa', function (g) { return fmt(g.steamP, 2); }],
      ['БРУ-А 開度 %', function (g) { return fmt(g.bruA[k] * 100); }], ['БЗОК', function (g) { return g.msiv[k] ? '開' : '閉'; }]],
      '<div class="row" style="margin-bottom:5px"><span class="lbl">給水弁</span>' + btn2(['fvDn', 'fvUp'], k, '−5', '＋5') + '</div><div class="row" style="margin-bottom:5px"><span class="lbl">БРУ-А</span>' + btn2(['baDn', 'baUp'], k, '−', '＋') + '</div><div class="row"><span class="lbl">БЗОК</span>' + btn2(['msOpen', 'msClose'], k, '開', '閉', 1) + '</div>',
      k === 0 ? '給水は蒸気流量と水位の 2 要素で自動。手動にすると 4 基とも手動。БРУ-А は 7.35 MPa で開く大気放出弁 (推定)。' : (k === 3 ? '<button data-a="baA">БРУ-А 自動に戻す</button>' : null));
  })(k);

  // タービン
  panel('tbCols', 'タービン K-1200 (3000 rpm)', '51-21', [
    ['回転数 rpm', function (g) { return fmt(g.rpm); }], ['速度目標 / 基準 rpm', function (g) { return fmt(g.speedTarget) + ' / ' + fmt(g.rpmRef); }], ['昇速率 rpm/s', function (g) { return fmt(g.accel, 1); }],
    ['調速弁 %', function (g) { return fmt(g.gv * 100, 1); }], ['主蒸気 圧力 MPa', function (g) { return fmt(g.steamP, 2); }], ['主蒸気 温度 ℃', function (g) { return fmt(g.steamT, 0); }], ['状態', function (g) { return g.tgTripped ? 'トリップ' : '運転'; }]],
    '<div class="row" style="margin-bottom:5px"><button data-a="tgReset" class="grn">TG 復帰</button><button data-a="tgTrip" class="drk">TG トリップ</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">速度目標</span><button data-a="spd0">0</button><button data-a="spd1500">1500</button><button data-a="spd3000">3000</button></div><div class="row"><span class="lbl">昇速率</span><button data-a="acDn">−1</button><button data-a="acUp">＋1</button></div>',
    '並列前は調速装置が速度目標を追う。遮断器は 3000 ±15 rpm で投入でき、初負荷 5% をとる。タービンの形式・回転数は推定。');
  panel('tbCols', '発電機・負荷', '54-21', [
    ['電気出力 MW', function (g) { return fmt(g.elecMW); }], ['負荷設定 MW', function (g) { return fmt(g.loadSet); }], ['負荷基準 MW', function (g) { return fmt(g.loadRef); }],
    ['負荷変化率 MW/s', function (g) { return fmt(g.loadRate, 1); }], ['遮断器', function (g) { return g.brk ? '入' : '切'; }], ['АРМ', function (g) { return g.armOn ? g.armMode + ' モード' : '切'; }]],
    '<div class="row" style="margin-bottom:5px"><button data-a="cbOn" class="grn">遮断器 入</button><button data-a="cbOff">切</button><button data-a="armN">АРМ N</button><button data-a="armT">АРМ T</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">負荷</span><button data-a="ldDn50">−50</button><button data-a="ldDn">−10</button><button data-a="ldUp">＋10</button><button data-a="ldUp50">＋50</button></div><div class="row"><span class="lbl">変化率</span><button data-a="lrDn">−</button><button data-a="lrUp">＋</button></div>',
    'АРМ T モード: 原子炉 (第 10 群) が主蒸気圧を保ち、タービンは負荷設定に従う。N モード: 原子炉が出力目標を保ち、タービン調速が主蒸気圧を保つ。主蒸気圧が 0.4 MPa 以上下がると負荷を戻す。');
  panel('tbCols', '復水器・蒸気放出', '42-21', [
    ['真空 kPa', function (g) { return fmt(g.vacuum); }], ['БРУ-К 開度 %', function (g) { return fmt(g.bruK * 100); }], ['СПОТ 熱除去 kg/s', function (g) { return fmt(g.spotFlow, 1); }],
    ['給水ポンプ 台数', function (g) { return g.feedPumps + (g.auxFeed ? ' + 補助' : ''); }], ['給水流量 kg/s', function (g) { return fmt(g.feedFlow); }], ['主蒸気流量 kg/s', function (g) { return fmt(g.steamFlow); }]],
    '<div class="row" style="margin-bottom:5px"><span class="lbl">БРУ-К</span><button data-a="bkA">自動</button><button data-a="bkM">手動</button><button data-a="bkDn">−</button><button data-a="bkUp">＋</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">補助給水</span><button data-a="auxOn" class="grn">入</button><button data-a="auxOff">切</button><span class="lbl">循環水</span><button data-a="cwOn" class="grn">入</button><button data-a="cwOff">切</button></div><div class="row"><span class="lbl">給水ポンプ</span><button data-a="fpDn">−</button><button data-a="fpUp">＋</button></div>',
    'БРУ-К (復水器への蒸気放出) 60%、SG 安全弁 7.85 MPa (推定)。СПОТ は SG の蒸気を格納容器外の空冷器で凝縮して SG へ戻す受動系。');

  // 核計装・反応度
  var gb = $('gbar'), gl = $('glab'), gi = [];
  for (var z = 0; z < 12; z++) { var e = document.createElement('i'); if (z === 9) e.className = 'w'; gb.appendChild(e); gi.push(e); gl.insertAdjacentHTML('beforeend', '<span>' + (z + 1) + '</span>'); }
  var grpVals = [];
  for (z = 0; z < 12; z++) {
    var r = document.createElement('div'); r.className = 'row'; r.style.marginBottom = '2px';
    r.innerHTML = '<span class="lbl" style="width:52px">第 ' + (z + 1) + ' 群</span><div class="dwin num" style="width:52px"><span>0</span></div><button data-a="gOut" data-i="' + z + '" class="sbtn">引抜</button><button data-a="gStop" data-i="' + z + '" class="sbtn">停止</button><button data-a="gIn" data-i="' + z + '" class="sbtn">挿入</button>';
    $('grpRows').appendChild(r); grpVals.push(r.querySelector('.dwin span'));
  }
  var nisV = [['出力 %', function (g) { return fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 5 : 2); }], ['出力目標 / 追従値 %', function (g) { return fmt(g.powerSet * 100, 1) + ' / ' + fmt(g.powerTarget * 100, g.powerTarget < 0.01 ? 4 : 1); }],
    ['周期 s', function (g) { return Math.abs(g.period) > 9999 ? '∞' : fmt(g.period, 0); }], ['Xe-135 (定格平衡比)', function (g) { return fmt(g.xeRel, 3); }], ['I-135 (定格平衡比)', function (g) { return fmt(g.iRel, 3); }], ['崩壊熱 %', function (g) { return fmt(g.decayFrac * 100, 2); }]];
  var rhoV = [['制御棒', 'rods'], ['ホウ酸', 'boron'], ['Xe', 'xe'], ['燃料温度 (ドップラー)', 'fuel'], ['減速材温度', 'mod'], ['合計', 'total']];
  $('nisVals').innerHTML = nisV.map(function (r) { return '<div class="vgrid"><span class="lbl">' + r[0] + '</span><div class="dwin num"><span>0</span></div></div>'; }).join('');
  $('rhoVals').innerHTML = rhoV.map(function (r) { return '<div class="vgrid"><span class="lbl">' + r[0] + '</span><div class="dwin num"><span>0</span></div></div>'; }).join('') +
    '<div class="vgrid"><span class="lbl">H3BO3 濃度 g/kg</span><div class="dwin num"><span>0</span></div></div><div class="vgrid"><span class="lbl">補給</span><div class="dwin num"><span>0</span></div></div>';
  var nisLog = $('nisLog'), nx = nisLog.getContext('2d'), nh = [], lastN = -1;
  function drawLog() {
    var w = nisLog.width, h = nisLog.height; nx.fillStyle = '#0b0e0b'; nx.fillRect(0, 0, w, h);
    nx.strokeStyle = '#2b3a2b'; nx.fillStyle = '#7e9a7e'; nx.font = '10px monospace';
    for (var d = 0; d <= 10; d++) { var y = h - d / 10 * h; nx.beginPath(); nx.moveTo(0, y); nx.lineTo(w, y); nx.stroke(); nx.fillText('1e' + (d - 9), 2, y - 2); }
    nx.strokeStyle = '#9fe870'; nx.lineWidth = 1.6; nx.beginPath();
    nh.forEach(function (p, i) { var x = w - (nh.length - 1 - i) * (w / 300), y = h - (Math.log10(Math.max(p[0], 1e-9)) + 9) / 10 * h; i ? nx.lineTo(x, y) : nx.moveTo(x, y); }); nx.stroke();
    nx.strokeStyle = '#e8a33a'; nx.beginPath();
    nh.forEach(function (p, i) { var x = w - (nh.length - 1 - i) * (w / 300), y = h - p[1] / 2.5 * h; i ? nx.lineTo(x, y) : nx.moveTo(x, y); }); nx.stroke(); nx.lineWidth = 1;
    nx.fillStyle = '#9fe870'; nx.fillText('中性子出力 (対数)', w - 120, 12); nx.fillStyle = '#e8a33a'; nx.fillText('Xe (0〜2.5)', w - 120, 24);
  }

  // 保護
  var mn = function (a) { return Math.min.apply(null, a); };
  var P1 = [['中性子出力 高', '107 %', function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; }, function (g) { return g.powerFrac > 1.04; }],
    ['周期 短 (10% 未満)', '10 s', function (g) { return Math.abs(g.period) > 9999 ? '∞' : fmt(g.period, 0) + ' s'; }, function (g) { return g.alarms.PERIOD; }],
    ['1 次圧 高', '17.7 MPa', function (g) { return fmt(g.p1, 2) + ' MPa'; }, function (g) { return g.p1 > 16.8; }],
    ['1 次圧 低 (75% 超)', '14.7 MPa', function (g) { return fmt(g.p1, 2) + ' MPa'; }, function (g) { return g.p1 < 15.2 && g.tCool > 260; }],
    ['1 次圧 低低', '13.7 MPa', function (g) { return fmt(g.p1, 2) + ' MPa'; }, function (g) { return g.p1 < 14.5 && g.tCool > 260; }],
    ['加圧器 水位 低', '20 %', function (g) { return fmt(g.pzrLevel * 100, 0) + ' %'; }, function (g) { return g.pzrLevel < 0.3; }],
    ['炉出口 サブクール 低', '5 ℃', function (g) { return fmt(g.subcool, 1) + ' ℃'; }, function (g) { return g.subcool < 10; }],
    ['ГЦН 2 台以上 停止', '2 台', function (g) { return g.pumpOn.filter(Boolean).length + ' 台運転'; }, function (g) { return g.pumpOn.filter(Boolean).length < 4; }],
    ['SG 水位 低', '−0.8 m', function (g) { return fmt(mn(g.sgLevel), 2) + ' m'; }, function (g) { return mn(g.sgLevel) < -0.4; }],
    ['主蒸気圧 低', '5.0 MPa', function (g) { return fmt(g.steamP, 2) + ' MPa'; }, function (g) { return g.steamP < 6.3; }],
    ['主蒸気圧 高', '8.0 MPa', function (g) { return fmt(g.steamP, 2) + ' MPa'; }, function (g) { return g.steamP > 7.3; }]];
  var P2 = [['ПЗ-1 中性子出力 高', '104 %', function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; }, function (g) { return g.powerFrac > 1.02; }],
    ['ПЗ-1 1 次圧 高', '17.2 MPa', function (g) { return fmt(g.p1, 2) + ' MPa'; }, function (g) { return g.p1 > 16.8; }],
    ['ПЗ-1 主蒸気圧 高', '7.6 MPa', function (g) { return fmt(g.steamP, 2) + ' MPa'; }, function (g) { return g.steamP > 7.3; }],
    ['ПЗ-1 ГЦН 3 台で 67% 超', '67 %', function (g) { return g.pumpOn.filter(Boolean).length + ' 台'; }, function (g) { return g.pumpOn.filter(Boolean).length < 4; }],
    ['ПЗ-2 中性子出力', '102 %', function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; }, function (g) { return g.powerFrac > 1.0; }],
    ['УПЗ ГЦН 停止・TG トリップ', '出力 75%/50% 超', function (g) { return g.upz ? '作動' : '—'; }, function (g) { return g.upz; }]];
  function protTbl(box, rows, extra) {
    $(box).innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#33373a;color:#fff"><th style="text-align:left;padding:3px">条件</th><th>設定</th><th>現在値</th><th>状態</th></tr>' +
      rows.map(function (r) { return '<tr style="border-bottom:1px solid #b9b29a"><td style="padding:4px 3px;font-weight:700">' + r[0] + '</td><td class="num" style="text-align:center">' + r[1] + '</td><td class="num" style="text-align:center"></td><td style="text-align:center"><span class="lamp"></span></td></tr>'; }).join('') + '</table>' + extra;
  }
  protTbl('prot1', P1, '<div class="row" style="margin-top:10px"><span class="lbl">原因</span><div class="dwin num" style="flex:1" id="azWhy">—</div><button data-a="azRst">АЗ 復帰</button></div>');
  protTbl('prot2', P2, '<div class="row" style="margin-top:8px"><button data-a="upz" class="drk">УПЗ 手動</button><button data-a="upzRst">УПЗ 復帰</button></div>');
  var eccsV = [['ГЕ-1 水量 (4 基) %', function (g) { return g.ge.map(function (x) { return fmt(x * 100); }).join('/'); }], ['ГЕ 隔離', function (g) { return g.geIso ? '隔離' : '待機'; }], ['高圧注入', function (g) { return g.hpi ? '注入中' : '待機'; }]];
  $('eccsVals').innerHTML = eccsV.map(function (r) { return '<div class="vgrid"><span class="lbl">' + r[0] + '</span><div class="dwin num"><span>0</span></div></div>'; }).join('');
  function updProt(box, rows, g, act) {
    var tr = $(box).querySelectorAll('tr');
    rows.forEach(function (r, i) { var c = tr[i + 1].children; c[2].textContent = r[2](g); c[3].firstChild.className = 'lamp ' + (act(i) ? 'r' : r[3](g) ? 'y' : 'g'); });
  }

  // 記録・保守
  var PENS = [['中性子出力 %', '#c22e1f', 0, 120, function (g) { return g.powerFrac * 100; }], ['炉出口 ℃', '#2456a8', 260, 340, function (g) { return g.tOut; }],
    ['1 次圧 MPa', '#5c8fd6', 12, 18, function (g) { return g.p1; }], ['主蒸気圧 MPa', '#2e7d32', 4, 8, function (g) { return g.steamP; }],
    ['電気出力 MW', '#7b4fa0', 0, 1300, function (g) { return g.elecMW; }], ['第 10 群 %', '#b8860b', 0, 100, function (g) { return g.rod[9] * 100; }]];
  $('recLeg').innerHTML = PENS.map(function (p) { return '<span style="color:' + p[1] + ';font-weight:700">■ ' + p[0] + ' (' + p[2] + '–' + p[3] + ')</span>'; }).join('');
  var rh = [], cv = $('recBig'), rx = cv.getContext('2d'), lastR = -1;
  function drawBig() {
    var w = cv.width, h = cv.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a';
    for (var q = 1; q < 10; q++) { rx.beginPath(); rx.moveTo(0, h * q / 10); rx.lineTo(w, h * q / 10); rx.stroke(); }
    for (q = 1; q < 12; q++) { rx.beginPath(); rx.moveTo(w * q / 12, 0); rx.lineTo(w * q / 12, h); rx.stroke(); }
    PENS.forEach(function (p, j) { rx.strokeStyle = p[1]; rx.lineWidth = 1.6; rx.beginPath(); rh.forEach(function (r, i) { var x = w - (rh.length - 1 - i) * (w / 360), y = h - Math.max(0, Math.min(1, (r[j] - p[2]) / (p[3] - p[2]))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke(); });
    rx.lineWidth = 1;
  }
  var KEY = 'pps_vver1200_slot_';
  for (var n = 1; n <= 3; n++) (function (n) {
    var r = document.createElement('div'); r.className = 'row'; r.style.marginBottom = '5px';
    r.innerHTML = '<span class="lbl" style="width:40px">枠 ' + n + '</span><button class="grn">保存</button><button>読込</button><span class="lbl" style="flex:1;font-weight:400"></span>';
    var b = r.querySelectorAll('button'), info = r.querySelectorAll('.lbl')[1];
    function show() { try { var d = JSON.parse(localStorage.getItem(KEY + n) || 'null'); info.textContent = d ? d.label : '空'; } catch (e) { info.textContent = '空'; } }
    b[0].onclick = function () { var s = S(), o = {}; Object.keys(s).forEach(function (k) { if (typeof s[k] !== 'function' && k !== 'ic' && k !== 'def') o[k] = s[k]; }); var g = s.getState(); localStorage.setItem(KEY + n, JSON.stringify({ label: new Date().toLocaleString('ja-JP') + ' 出力 ' + (g.powerFrac * 100).toFixed(1) + '%', st: o })); show(); };
    b[1].onclick = function () { var d = JSON.parse(localStorage.getItem(KEY + n) || 'null'); if (!d) return; var s = S(); Object.keys(d.st).forEach(function (k) { s[k] = d.st[k]; }); };
    $('slots').appendChild(r); show();
  })(n);

  setInterval(function () {
    var g = S().getState(), vis = function (id) { return $(id).style.display !== 'none'; };
    if (Math.floor(g.t / 10) !== lastR) { lastR = Math.floor(g.t / 10); rh.push(PENS.map(function (p) { return p[4](g); })); if (rh.length > 360) rh.shift(); }
    if (Math.floor(g.t / 4) !== lastN) { lastN = Math.floor(g.t / 4); nh.push([g.powerFrac, g.xeRel]); if (nh.length > 300) nh.shift(); }
    PANELS.forEach(function (p) { if (vis(p.tab.replace('Cols', 'Tab'))) p.rows.forEach(function (r, i) { p.v[i].textContent = r[1](g); }); });
    if (vis('nisTab')) {
      g.rod.forEach(function (v, i) { gi[i].style.height = (v * 100) + '%'; grpVals[i].textContent = fmt(v * 100, 1); });
      var nv = $('nisVals').querySelectorAll('.dwin span'); nisV.forEach(function (r, i) { nv[i].textContent = r[1](g); });
      var rv = $('rhoVals').querySelectorAll('.dwin span'); rhoV.forEach(function (r, i) { rv[i].textContent = fmt(g.rhoPcm[r[1]], 1); });
      rv[rhoV.length].textContent = fmt(g.boron, 3); rv[rhoV.length + 1].textContent = g.makeup === 'dilute' ? '希釈' : g.makeup === 'borate' ? 'ホウ酸注入' : '停止';
      drawLog();
    }
    if (vis('safTab')) {
      updProt('prot1', P1, g, function () { return g.scram; });
      updProt('prot2', P2, g, function (i) { return i < 4 ? g.pz1 : (i === 4 ? g.pz2 : g.upz); });
      $('azWhy').textContent = g.azReason || '—';
      var ev = $('eccsVals').querySelectorAll('.dwin span'); eccsV.forEach(function (r, i) { ev[i].textContent = r[1](g); });
    }
    if (vis('recTab')) { drawBig(); $('evlogBig').innerHTML = g.events.slice().reverse().map(function (ev) { return hms(ev.t) + ' ' + ev.msg; }).join('<br>'); }
  }, 250);
})();

/* ---------------- 系統盤 */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', svg = document.getElementById('sysSvg'), fmt = window.vverFmt;
  function el(tag, a, txt) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
  function pipe(d, c) { return el('path', { d: d, fill: 'none', stroke: c || '#9aa0a4', 'stroke-width': 6, 'stroke-linejoin': 'round' }); }
  function label(x, y, t) { return el('text', { x: x, y: y, fill: '#e8e6da', 'font-size': 12, 'font-weight': 700 }, t); }
  var V = [];
  function val(x, y, fn) { el('rect', { x: x, y: y - 14, width: 80, height: 18, fill: '#0b0e0b', stroke: '#555' }); var t = el('text', { x: x + 76, y: y, fill: '#9fe870', 'font-size': 12, 'text-anchor': 'end', 'font-family': 'Consolas,monospace' }, ''); V.push([t, fn]); }
  // 原子炉容器
  el('rect', { x: 120, y: 250, width: 120, height: 260, rx: 50, fill: '#5a6470', stroke: '#c8ccd0', 'stroke-width': 2 });
  el('rect', { x: 140, y: 340, width: 80, height: 120, fill: '#c9a050', stroke: '#8a6a30' });
  label(110, 238, '原子炉容器'); label(140, 530, '炉心 163 体');
  val(140, 560, function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; });
  // 加圧器
  el('rect', { x: 300, y: 90, width: 46, height: 130, rx: 20, fill: '#4b5f6e', stroke: '#c8ccd0', 'stroke-width': 2 }); label(290, 80, '加圧器');
  pipe('M323 220 V300 H240', '#d9803a');
  val(356, 140, function (g) { return fmt(g.p1, 2) + ' MPa'; }); val(356, 162, function (g) { return fmt(g.pzrLevel * 100) + ' %'; });
  // 4 ループ: 高温管 → 横置き SG → ГЦН → 低温管
  [0, 1, 2, 3].forEach(function (L) {
    var y = 250 + L * 75, sx = 520;
    el('rect', { x: sx, y: y, width: 190, height: 50, rx: 25, fill: '#4b5f6e', stroke: '#c8ccd0', 'stroke-width': 2 }); label(sx + 22, y + 30, 'SG-' + (L + 1));
    pipe('M240 ' + (300 + L * 12) + ' H420 V' + (y + 18) + ' H' + sx, '#d9803a');
    el('circle', { cx: 460, cy: y + 52, r: 14, fill: '#46505a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(478, y + 70, 'ГЦН-' + (L + 1));
    pipe('M' + sx + ' ' + (y + 36) + ' H474 M446 ' + (y + 52) + ' H260 V' + (440 + L * 12) + ' H240', '#6a9fd0');
    pipe('M' + (sx + 95) + ' ' + y + ' V60', '#e0e0e0');
  });
  val(270, 260, function (g) { return fmt(g.tOut, 1) + ' ℃'; }); label(270, 282, '炉出口');
  val(270, 560, function (g) { return fmt(g.tIn, 1) + ' ℃'; }); label(270, 582, '炉入口');
  // 主蒸気・タービン
  pipe('M615 60 H960', '#e0e0e0');
  el('polygon', { points: '960,20 1080,0 1080,120 960,100', fill: '#56606a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(895, 152, 'タービン 3000 rpm');
  el('circle', { cx: 1160, cy: 60, r: 40, fill: '#56606a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(1130, 120, '発電機');
  el('line', { x1: 1080, y1: 60, x2: 1120, y2: 60, stroke: '#c8ccd0', 'stroke-width': 6 });
  val(740, 50, function (g) { return fmt(g.steamP, 2) + ' MPa'; }); label(740, 32, '主蒸気');
  val(1120, 160, function (g) { return fmt(g.elecMW) + ' MW'; }); val(1120, 182, function (g) { return fmt(g.rpm) + ' rpm'; });
  el('rect', { x: 960, y: 240, width: 160, height: 80, fill: '#46505a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(1010, 232, '復水器');
  pipe('M1020 110 V240', '#e0e0e0'); pipe('M880 60 V200 H990 V240', '#e0e0e0'); label(800, 210, 'БРУ-К'); val(800, 232, function (g) { return fmt(g.bruK * 100) + ' %'; });
  val(970, 290, function (g) { return fmt(g.vacuum) + ' kPa'; });
  pipe('M1040 320 V640 H800 V512 H710', '#6ab04c'); label(1050, 600, '給水 (225 ℃, 推定)'); val(1050, 625, function (g) { return fmt(g.feedFlow) + ' kg/s'; });
  // СПОТ (受動熱除去)
  el('rect', { x: 760, y: 120, width: 110, height: 44, fill: '#3e5560', stroke: '#c8ccd0', 'stroke-width': 2 }); label(770, 146, 'СПОТ 空冷器');
  val(770, 186, function (g) { return g.spot ? fmt(g.spotFlow, 1) + ' kg/s' : '待機'; });
  // ГЕ
  el('rect', { x: 60, y: 600, width: 60, height: 70, rx: 10, fill: '#4b5f6e', stroke: '#c8ccd0', 'stroke-width': 2 }); label(40, 690, 'ГЕ-1 ×4');
  pipe('M90 600 V560 H120', '#7fb3d5');
  setInterval(function () {
    if (document.getElementById('sysTab').style.display === 'none') return;
    var g = window.vverSim().getState(); V.forEach(function (v) { v[0].textContent = v[1](g); });
  }, 300);
})();
(function () { var q = new URLSearchParams(location.search).get('ic'); if (!q) return; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x.dataset.ic === q); }); })();
