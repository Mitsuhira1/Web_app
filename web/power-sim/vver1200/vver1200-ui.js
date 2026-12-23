/* 6号機 VVER-1200 操作盤 (engine-vver1200.js を駆動する) */
(function () {
  'use strict';
  var E = window.PowerPlantSimVVER1200;
  var DUM = document.createElement('div'); DUM.appendChild(document.createTextNode(''));
  var $ = function (id) { return document.getElementById(id) || DUM; };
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
    var test = Date.now() < testUntil;
    for (var k in almEls) { var on = test || g.alarms[k]; if (!g.alarms[k]) delete acked[k]; var e = almEls[k], ac = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') + (!acked[k] && !test ? ' blink' : '') : ''); if (e.className !== ac) e.className = ac; }   // 点滅は CSS (panel-std.css)。印は消さない
    g.pumpOn.forEach(function (o, i) { pEls[i].lamp.className = 'lamp ' + (o ? 'r' : 'g'); pEls[i].val.textContent = fmt(g.pumpRpm[i]); });
    $('wPs').textContent = fmt(g.powerSet * 100, 1);
    $('bArmOn').classList.toggle('on', g.armOn); $('bArmOff').classList.toggle('on', !g.armOn);
    $('bArmN').classList.toggle('on', g.armMode === 'N'); $('bArmT').classList.toggle('on', g.armMode === 'T');
    $('bDil').classList.toggle('on', g.makeup === 'dilute'); $('bBor').classList.toggle('on', g.makeup === 'borate'); $('bMkOff').classList.toggle('on', g.makeup === 'off');
    $('wFp').textContent = g.feedPumps; $('fpUp').classList.toggle('on', g.feedPumps > 0); $('fpDn').classList.toggle('on', g.feedPumps === 0); $('cwOn').classList.toggle('on', !!g.cwOn); $('cwOff').classList.toggle('on', !g.cwOn); [0, 1500, 3000].forEach(function (r) { $('bSpd' + r).classList.toggle('on', g.speedTarget === r || (r === 1500 && g.speedTarget > 0 && g.speedTarget < 3000)); }); $('bFwA').classList.toggle('on', g.feedAuto); $('bFwM').classList.toggle('on', !g.feedAuto);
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
    if (rate > 0) { sim.step(dt, rate); simT = sim.t; acc += dt * rate; if (acc >= 2) { acc = 0; var g = sim.getState(); hist.push({ n: g.powerFrac * 100, t: g.tOut, p: g.steamP }); if (hist.length > 300) hist.shift(); } }
    render(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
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

(function () {
  if (!window.PPSMA) return;
  PPSMA.sim(function () { return window.vverSim && window.vverSim(); });
  PPSMA.opt({ dig: 'dwin num' });
  function avg(a) { return (a[0] + a[1] + a[2] + a[3]) / 4; }
  PPSMA.add({ id: 'v9ps', kind: 'sp', name: '出力目標', tag: '13-12', lo: 0, hi: 104, labels: [0, 50, 100], unit: '%', dec: 1, cells: 4,
    sp: function (s) { return s.powerSet * 100; }, pv: function (s) { return s.getState().powerFrac * 100; },
    dn: function (s) { s.setPowerSet(s.powerSet - 0.01); }, up: function (s) { s.setPowerSet(Math.max(s.powerSet, 0.01) + 0.01); } });
  PPSMA.add({ id: 'v9fw', name: '給水調節弁', tag: '37-11', auto: true, stroke: 20, ramp: 40,
    get: function (s) { return avg(s.feedValve); }, set: function (s, v) { var m = s.__ma || {}; for (var i = 0; i < 4; i++) { s.setFeedValve(i, v); if (m['v9fv' + i]) m['v9fv' + i].cmd = v; } },
    isAuto: function (s) { return s.feedAuto; }, setAuto: function (s, on) { s.setFeedAuto(on); } });
  [0, 1, 2, 3].forEach(function (i) {
    PPSMA.add({ id: 'v9fv' + i, name: 'ПГ-' + (i + 1) + ' 給水弁', tag: '37-1' + (i + 2), auto: true, stroke: 20, ramp: 40,
      get: function (s) { return s.feedValve[i]; }, set: function (s, v) { s.setFeedValve(i, v); var m = s.__ma || {}; if (m.v9fw) m.v9fw.cmd = avg(s.feedValve); },
      isAuto: function (s) { return s.feedAuto; }, setAuto: function (s, on) { s.setFeedAuto(on); } });
    PPSMA.add({ id: 'v9ba' + i, name: 'ПГ-' + (i + 1) + ' БРУ-А', tag: '42-3' + (i + 6), auto: true, stroke: 15, ramp: 30,
      get: function (s) { return s.bruA[i]; }, set: function (s, v) { s.setBruA(i, v); },
      isAuto: function (s) { return s.bruAAuto; }, setAuto: function (s, on) { if (on) s.setBruAAuto(true); else s.setBruA(i, s.bruA[i]); } });
  });
  PPSMA.add({ id: 'v9bk', name: 'БРУ-К', tag: '42-14', auto: true, stroke: 15, ramp: 30,
    get: function (s) { return s.bruK; }, set: function (s, v) { s.setBruK(v); },
    isAuto: function (s) { return s.bruKAuto; }, setAuto: function (s, on) { if (on) s.setBruKAuto(true); else s.setBruK(s.bruK); } });
  PPSMA.add({ id: 'v9ld', kind: 'sp', name: '負荷設定', tag: '51-21', lo: 0, hi: 1300, labels: [0, 600, 1200], unit: 'MW', dec: 0, cells: 4,
    sp: function (s) { return s.loadSet; }, pv: function (s) { return s.getState().elecMW; },
    dn: function (s) { s.setLoad(s.loadSet - 10); }, up: function (s) { s.setLoad(s.loadSet + 10); } });
  PPSMA.add({ id: 'v9lr', kind: 'sp', name: '負荷変化率', tag: '51-22', lo: 0, hi: 20, labels: [0, 10, 20], unit: 'MW/s', dec: 1, cells: 4,
    sp: function (s) { return s.loadRate; }, pv: function (s) { return s.loadRate; },
    dn: function (s) { s.setLoadRate(s.loadRate - 0.5); }, up: function (s) { s.setLoadRate(s.loadRate + 0.5); } });
  PPSMA.add({ id: 'v9ht', kind: 'sp', name: '加圧器ヒータ', tag: '33-12', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 0, cells: 4,
    sp: function (s) { return s.pzrHeater * 100; }, pv: function (s) { return s.pzrHeater * 100; },
    dn: function (s) { s.setPzrHeater(s.pzrHeater - 0.1); }, up: function (s) { s.setPzrHeater(s.pzrHeater + 0.1); } });
  PPSMA.add({ id: 'v9sp', name: 'スプレイ弁', tag: '33-13', auto: true, stroke: 10, ramp: 30,
    get: function (s) { return s.pzrSpray; }, set: function (s, v) { s.setPzrSpray(v); },
    isAuto: function (s) { return s.pzrAuto; }, setAuto: function (s, on) { s.setPzrAuto(on); } });
  PPSMA.add({ id: 'v9ch', name: '充てん弁', tag: '33-14', auto: true, stroke: 10, ramp: 30,
    get: function (s) { return s.charging; }, set: function (s, v) { s.setCharging(v); },
    isAuto: function (s) { return s.pzrLvlAuto; }, setAuto: function (s, on) { s.setPzrLvlAuto(on); } });
})();
