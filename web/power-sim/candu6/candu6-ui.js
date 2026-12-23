/* 5号機 CANDU 6 操作盤 (engine-candu6.js を駆動する) */
(function () {
  'use strict';
  var E = window.PowerPlantSimCANDU6;
  var $ = function (id) { return document.getElementById(id); };
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return q && /^(rated|hotStandby|hotZero|cold)$/.test(q) ? q : 'rated'; })(), sim = E.createSimulator(icId), rate = 1, simT = 0, hist = [];
  function fmt(v, d) { return (isFinite(v) ? v : 0).toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function hms(t) { t = Math.floor(t || 0); return [t / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':'); }
  window.candu6Sim = function () { return sim; };
  window.candu6Fmt = fmt; window.candu6Hms = hms;

  // ---------------- 指示
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 103, 1],
    ['21-11', '入口ヘッダ', '℃', 200, 320, function (g) { return g.tIn; }, null, 0],
    ['21-12', '出口ヘッダ', '℃', 200, 330, function (g) { return g.tOut; }, 312, 0],
    ['33-11', '1 次 圧力', 'MPa', 6, 12, function (g) { return g.htP; }, 10.3, 2],
    ['33-12', '加圧器 水位', '%', 0, 100, function (g) { return g.pzrLevel * 100; }, 85, 0],
    ['41-11', '主蒸気 圧力', 'MPa', 0, 6, function (g) { return g.steamP; }, 5.1, 2],
    ['36-11', 'SG 水位 (平均)', 'm', -2, 2, function (g) { return (g.sgLevel[0] + g.sgLevel[1] + g.sgLevel[2] + g.sgLevel[3]) / 4; }, 0.8, 2],
    ['51-11', '電気出力', 'MW', 0, 800, function (g) { return g.elecMW; }, null, 0]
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
    ['N_HI', '出力 高'], ['ROP', '局所過出力'], ['LOGRATE', '対数率 高'], ['HT_P_HI', '1次圧 高'],
    ['HT_P_LO', '1次圧 低'], ['PZR_LVL_LO', '加圧器水位 低'], ['PZR_LVL_HI', '加圧器水位 高'], ['HT_FLOW_LO', '1次流量 低'],
    ['SG_LVL_LO', 'SG 水位 低'], ['SG_LVL_HI', 'SG 水位 高'], ['STEAM_P_HI', '主蒸気圧 高'], ['STEAM_P_LO', '主蒸気圧 低'],
    ['MOD_T_HI', '減速材 温度高'], ['LRV', '液体逃し弁 開'], ['SV', '安全弁 吹出'], ['VOID', 'チャネル ボイド'],
    ['LZC_HI', 'ゾーン水位 高'], ['LZC_LO', 'ゾーン水位 低'], ['XE_OVR', '調整棒 引抜中'], ['SETBACK', 'セットバック'],
    ['STEPBACK', 'ステップバック'], ['TG_TRIP', 'TG トリップ'], ['SDS1', 'SDS1 作動'], ['SDS2', 'SDS2 作動']
  ];
  var HEAVY = { ROP: 1, LOGRATE: 1, SDS1: 1, SDS2: 1, HT_P_LO: 1, STEPBACK: 1, LRV: 1 };
  var almEls = {}, acked = {}, testUntil = 0;
  ALARMS.forEach(function (a) { var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d; });
  $('almAck').onclick = function () { var g = sim.getState(); for (var k in almEls) if (g.alarms[k]) acked[k] = 1; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- ポンプ
  var pEls = [];
  for (var i = 0; i < 4; i++) (function (i) {
    var r = document.createElement('div'); r.className = 'pumprow'; r.style.gridTemplateColumns = '54px 12px 40px 40px 1fr';
    r.innerHTML = '<span class="nm">HTP-' + (i + 1) + '</span><span class="lamp"></span><button class="grn">起動</button><button>停止</button><div class="dwin num"><span>0</span><small>rpm</small></div>';
    var b = r.querySelectorAll('button'); b[0].onclick = function () { sim.pumpStart(i); }; b[1].onclick = function () { sim.pumpStop(i); };
    $('pOps').appendChild(r); pEls.push({ lamp: r.querySelector('.lamp'), val: r.querySelector('.dwin span') });
  })(i);

  // ---------------- 操作 (data-a)
  var ACT = {
    psDn5: function (s) { s.setPowerSet(s.powerSet - 0.05); }, psDn: function (s) { s.setPowerSet(s.powerSet - 0.01); },
    psUp: function (s) { s.setPowerSet(s.powerSet + 0.01); }, psUp5: function (s) { s.setPowerSet(s.powerSet + 0.05); },
    rr: function (s, b) { s.setRampRate(+b.dataset.v); document.querySelectorAll('[data-a="rr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    modeN: function (s) { s.setMode('normal'); }, modeA: function (s) { s.setMode('alternate'); },
    rrsA: function (s) { s.setRrsAuto(true); }, rrsM: function (s) { s.setRrsAuto(false); s.lzcManual = s.lzc; },
    lzDn: function (s) { s.setLzc((s.lzcManual != null ? s.lzcManual : s.lzc) - 0.05); }, lzUp: function (s) { s.setLzc((s.lzcManual != null ? s.lzcManual : s.lzc) + 0.05); },
    mcaIn: function (s) { s.mcaMove(true); }, mcaOut: function (s) { s.mcaMove(false); },
    fpDn: function (s) { s.setFeedPumps(s.feedPumps - 1); }, fpUp: function (s) { s.setFeedPumps(s.feedPumps + 1); },
    fwA: function (s) { s.setFeedAuto(true); }, fwM: function (s) { s.setFeedAuto(false); },
    cdA: function (s) { s.setCsdvAuto(true); }, cdM: function (s) { s.setCsdv(s.csdv); },
    cdDn: function (s) { s.setCsdv(s.csdv - 0.05); }, cdUp: function (s) { s.setCsdv(s.csdv + 0.05); },
    asDn: function (s) { s.setAsdv(s.asdv - 0.1); }, asUp: function (s) { s.setAsdv(s.asdv + 0.1); },
    cwOn: function (s) { s.setCW(true); }, cwOff: function (s) { s.setCW(false); },
    tgReset: function (s) { s.tgReset(); }, tgTrip: function (s) { s.tgTrip('手動'); },
    spd0: function (s) { s.setSpeedTarget(0); }, spd1800: function (s) { s.setSpeedTarget(1800); }, spd900: function (s) { s.setSpeedTarget(900); },
    acDn: function (s) { s.setAccel(s.accel - 1); }, acUp: function (s) { s.setAccel(s.accel + 1); },
    cbOn: function (s) { s.breaker(true); }, cbOff: function (s) { s.breaker(false); },
    ldDn: function (s) { s.setLoad(s.loadSet - 10); }, ldUp: function (s) { s.setLoad(s.loadSet + 10); },
    ldDn50: function (s) { s.setLoad(s.loadSet - 50); }, ldUp50: function (s) { s.setLoad(s.loadSet + 50); },
    lrDn: function (s) { s.setLoadRate(s.loadRate - 0.5); }, lrUp: function (s) { s.setLoadRate(s.loadRate + 0.5); },
    sds2: function (s) { s.tripSDS2('手動'); }, rst1: function (s) { s.resetSDS1(); }, rst2: function (s) { s.resetSDS2(); },
    pzA: function (s) { s.setHtPAuto(true); }, pzM: function (s) { s.setHtPAuto(false); },
    htDn: function (s) { s.pzrHeaters(s.pzrHeater - 0.1); }, htUp: function (s) { s.pzrHeaters(s.pzrHeater + 0.1); },
    blDn: function (s) { s.pzrBleedSet(s.pzrBleed - 0.1); }, blUp: function (s) { s.pzrBleedSet(s.pzrBleed + 0.1); },
    sdcOn: function (s) { s.setSdc(true); }, sdcOff: function (s) { s.setSdc(false); }, gss: function (s) { s.gssRemove(); },
    purOn: function (s) { s.purify(true); }, purOff: function (s) { s.purify(false); },
    fvDn: function (s, b) { var k = +b.dataset.i; s.setFeedValve(k, s.feedValve[k] - 0.05); }, fvUp: function (s, b) { var k = +b.dataset.i; s.setFeedValve(k, s.feedValve[k] + 0.05); },
    pStart: function (s, b) { s.pumpStart(+b.dataset.i); }, pStop: function (s, b) { s.pumpStop(+b.dataset.i); },
    adjIn: function (s, b) { s.adjust(+b.dataset.i, true); }, adjOut: function (s, b) { s.adjust(+b.dataset.i, false); }
  };
  window.candu6Act = ACT;
  document.getElementById('board').addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](sim, b); });
  $('azCover').onclick = function () { $('azCover').classList.add('open'); $('azBtn').hidden = false; setTimeout(function () { $('azCover').classList.remove('open'); $('azBtn').hidden = true; }, 8000); };
  $('azBtn').onclick = function () { sim.tripSDS1('手動'); };

  // ---------------- 設定・模擬速度
  $('setBtn').onclick = function () { $('setPop').hidden = !$('setPop').hidden; };
  Array.prototype.forEach.call(document.querySelectorAll('.icbtn'), function (b) {
    b.onclick = function () { icId = b.dataset.ic; sim = E.createSimulator(icId); hist = []; simT = 0; acked = {}; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.rateBtn'), function (b) {
    b.onclick = function () { rate = +b.dataset.r; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  // タブ
  var VIEWS = ['main', 'nis', 'pri', 'sg', 'tb', 'saf', 'rec', 'sys'];
  Array.prototype.forEach.call(document.querySelectorAll('#tabs .tabbtn'), function (b) {
    b.onclick = function () {
      document.querySelectorAll('#tabs .tabbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
      VIEWS.forEach(function (v) { $(v + 'Tab').style.display = v === b.dataset.view ? '' : 'none'; });
    };
  });

  // ---------------- 炉心図 (正面から見たチャネル 380 本。色はチャネル出力の目安)
  var cm = $('coreMap'), cx = cm.getContext('2d'), ch = [];
  (function () {   // 22 × 22 の格子のうち半径 11 以内を数え、380 本に合わせる
    var all = [];
    for (var r = 0; r < 22; r++) for (var c = 0; c < 22; c++) { var x = c - 10.5, y = r - 10.5, d = Math.sqrt(x * x + y * y); all.push({ x: x, y: y, d: d }); }
    all.sort(function (a, b) { return a.d - b.d; }); ch = all.slice(0, 380);
  })();
  function drawCore(g) {
    var w = cm.width, h = cm.height; cx.fillStyle = '#565b54'; cx.fillRect(0, 0, w, h);
    var sc = 7.6;
    cx.strokeStyle = '#8a9096'; cx.lineWidth = 2; cx.beginPath(); cx.arc(w / 2, h / 2, 11.4 * sc, 0, 6.3); cx.stroke();
    ch.forEach(function (c) {
      var zone = Math.floor((Math.atan2(c.y, c.x) + Math.PI) / (2 * Math.PI) * 7) % 7 + (c.y > 0 ? 7 : 0);
      var f = (1.08 - 0.42 * Math.pow(c.d / 11, 2)) * (1 - (g.lzcZone[zone % 14] - g.lzc) * 0.6) * g.powerFrac;
      cx.fillStyle = f > 0.95 ? '#c25e1e' : f > 0.75 ? '#cf8433' : f > 0.4 ? '#c9b458' : f > 0.05 ? '#8b957f' : '#6d7a86';
      cx.fillRect(w / 2 + c.x * sc - sc * 0.4, h / 2 + c.y * sc * 0.72 - sc * 0.3, sc * 0.8, sc * 0.6);
    });
  }
  var rc = $('rec'), rx = rc.getContext('2d');
  function drawRec() {
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 200) / 130; }], ['#2e7d32', function (p) { return p.p / 6; }]].forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke();
    });
  }

  function render() {
    var g = sim.getState();
    $('hMWe').textContent = fmt(g.elecMW); $('hMWt').textContent = fmt(g.thermalMW); $('hSet').textContent = fmt(g.powerSet * 100, 1); $('hClock').textContent = hms(simT);
    $('tabStat').textContent = '1次 ' + fmt(g.tIn) + '/' + fmt(g.tOut) + ' ℃ ' + fmt(g.htP, 2) + ' MPa  主蒸気 ' + fmt(g.steamP, 2) + ' MPa  ' + (g.mode === 'normal' ? '通常モード' : '代替モード');
    $('wPow').textContent = fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 4 : 1); $('wLr').textContent = fmt(g.logRate, 2);
    $('wRho').textContent = fmt(g.rhoMk.total, 2); $('wXe').textContent = fmt(g.xeRel, 2);
    var adj = g.adjBank.reduce(function (a, b) { return a + b; }, 0) / 7, mca = g.mca.reduce(function (a, b) { return a + b; }, 0) / 4;
    $('barLZC').style.width = (g.lzc * 100) + '%'; $('barADJ').style.width = (adj * 100) + '%'; $('barMCA').style.width = (mca * 100) + '%';
    $('barS1').style.width = (g.sds1 * 100) + '%'; $('barS2').style.width = (g.sds2 * 100) + '%';
    STRIPS.forEach(function (s, i) { var v = s[5](g); stripEls[i].ptr.style.left = Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)) + '%'; stripEls[i].val.textContent = fmt(v, s[7]); });
    var test = Date.now() < testUntil;
    for (var k in almEls) { var on = test || g.alarms[k]; if (!g.alarms[k]) delete acked[k]; var e = almEls[k], ac = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') + (!acked[k] && !test ? ' blink' : '') : ''); if (e.className !== ac) e.className = ac; }   // 点滅は CSS (panel-std.css)。印は消さない
    g.pumpOn.forEach(function (o, i) { pEls[i].lamp.className = 'lamp ' + (o ? 'r' : 'g'); pEls[i].val.textContent = fmt(g.pumpRpm[i]); });
    $('bModeN').classList.toggle('on', g.mode === 'normal'); $('bModeA').classList.toggle('on', g.mode !== 'normal');
    $('bRrsA').classList.toggle('on', g.rrsAuto); $('bRrsM').classList.toggle('on', !g.rrsAuto);
    $('wFp').textContent = g.feedPumps; $('fpUp').classList.toggle('on', g.feedPumps > 0); $('fpDn').classList.toggle('on', g.feedPumps === 0);
    $('cwOn').classList.toggle('on', !!sim.cwOn); $('cwOff').classList.toggle('on', !sim.cwOn);
    [0, 900, 1800].forEach(function (r) { $('bSpd' + r).classList.toggle('on', g.speedTarget === r || (r === 900 && g.speedTarget > 0 && g.speedTarget < 1800)); });
    $('wCd').firstChild.nodeValue = fmt(g.csdv * 100);
    $('tgLamp').className = 'lamp ' + (g.tgTripped ? 'g' : 'r'); $('cbLamp').className = 'lamp ' + (g.brk ? 'r' : 'g');
    $('wRpm').textContent = fmt(g.rpm) + ' rpm';
    $('bPzA').classList.toggle('on', sim.htPAuto); $('bPzM').classList.toggle('on', !sim.htPAuto); $('wHtP').textContent = fmt(g.htP, 2);
    $('sdcLamp').className = 'lamp ' + (g.sdcOn ? 'r' : 'g');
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
  var NS = 'http://www.w3.org/2000/svg', svg = document.getElementById('sysSvg'), fmt = window.candu6Fmt;
  function el(tag, a, txt) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
  function pipe(d, c) { return el('path', { d: d, fill: 'none', stroke: c || '#9aa0a4', 'stroke-width': 6, 'stroke-linejoin': 'round' }); }
  function label(x, y, t) { return el('text', { x: x, y: y, fill: '#e8e6da', 'font-size': 12, 'font-weight': 700 }, t); }
  var V = [];
  function val(x, y, unit, fn) { el('rect', { x: x, y: y - 14, width: 76, height: 18, fill: '#0b0e0b', stroke: '#555' }); var t = el('text', { x: x + 72, y: y, fill: '#9fe870', 'font-size': 12, 'text-anchor': 'end', 'font-family': 'Consolas,monospace' }, ''); V.push([t, fn, unit]); }
  // カランドリア (横置き)
  el('rect', { x: 60, y: 260, width: 300, height: 190, fill: '#5a6470', stroke: '#c8ccd0', 'stroke-width': 2, rx: 0 });
  for (var i = 0; i < 9; i++) el('line', { x1: 70, y1: 278 + i * 20, x2: 350, y2: 278 + i * 20, stroke: '#d0a060', 'stroke-width': 3 });
  label(70, 250, 'カランドリア (減速材 D2O) / 燃料チャネル 380 本');
  val(220, 505, '%', function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; }); label(130, 505, '中性子出力');
  // ヘッダ・SG・ポンプ (2 ループ)
  [0, 1].forEach(function (L) {
    var x = 470 + L * 250;
    el('rect', { x: x, y: 90, width: 70, height: 200, fill: '#4b5f6e', stroke: '#c8ccd0', 'stroke-width': 2 }); label(x + 6, 80, 'SG-' + (L * 2 + 1) + '/' + (L * 2 + 2));
    el('circle', { cx: x + 35, cy: 390, r: 24, fill: '#46505a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(x + 4, 434, 'HTP-' + (L * 2 + 1) + '/' + (L * 2 + 2));
    pipe('M360 ' + (300 + L * 60) + ' H' + (x - 30) + ' V110 H' + x, '#d9803a');
    pipe('M' + (x + 70) + ' 270 H' + (x + 90) + ' V390 H' + (x + 59));
    pipe('M' + (x + 11) + ' 390 H' + (x - 50) + ' V' + (420 + L * 20) + ' H360', '#6a9fd0');
    val(x - 20, 150, '℃', function (g) { return fmt(g.tOut) + ' ℃'; });
    val(x + 20, 482, '℃', function (g) { return fmt(g.tIn) + ' ℃'; }); label(x + 20, 500, '入口ヘッダ');
  });
  label(726, 655, '8 の字 2 ループ (出口→SG→HTP→入口)');
  // 加圧器
  el('rect', { x: 400, y: 60, width: 40, height: 110, fill: '#4b5f6e', stroke: '#c8ccd0', 'stroke-width': 2 }); label(380, 50, '加圧器');
  val(380, 195, '', function (g) { return fmt(g.htP, 2) + ' MPa'; }); val(380, 215, '', function (g) { return fmt(g.pzrLevel * 100) + ' %'; });
  // 蒸気・タービン
  pipe('M540 100 V40 H960', '#e0e0e0'); pipe('M790 100 V40');
  el('polygon', { points: '960,20 1080,0 1080,120 960,100', fill: '#56606a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(900, 128, 'タービン');
  el('circle', { cx: 1160, cy: 60, r: 40, fill: '#56606a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(1130, 120, '発電機');
  el('line', { x1: 1080, y1: 60, x2: 1120, y2: 60, stroke: '#c8ccd0', 'stroke-width': 6 });
  val(630, 70, '', function (g) { return fmt(g.steamP, 2) + ' MPa'; }); label(630, 92, '主蒸気'); val(1120, 150, '', function (g) { return fmt(g.elecMW) + ' MW'; }); val(1120, 170, '', function (g) { return fmt(g.rpm) + ' rpm'; });
  el('rect', { x: 960, y: 220, width: 160, height: 80, fill: '#46505a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(1050, 214, '復水器');
  pipe('M1020 110 V220', '#e0e0e0'); pipe('M900 40 V180 H990 V220', '#e0e0e0'); label(860, 198, 'CSDV'); val(830, 230, '', function (g) { return fmt(g.csdv * 100) + ' %'; });
  pipe('M1040 300 V700 H458 V250 H470', '#6ab04c'); pipe('M708 700 V250 H720', '#6ab04c'); label(1060, 640, '給水 (187 ℃, 推定)'); val(1060, 665, '', function (g) { return fmt(g.feedFlow) + ' kg/s'; });
  val(970, 270, '', function (g) { return fmt(g.vacuum) + ' kPa'; });
  // 減速材系
  pipe('M100 450 V600 H330 V450', '#7fb3d5'); el('rect', { x: 180, y: 580, width: 70, height: 40, fill: '#46505a', stroke: '#c8ccd0', 'stroke-width': 2 }); label(160, 640, '減速材 熱交換器');
  val(260, 560, '', function (g) { return fmt(g.tMod, 1) + ' ℃'; });
  setInterval(function () {
    if (document.getElementById('sysTab').style.display === 'none') return;
    var g = window.candu6Sim().getState(); V.forEach(function (v) { v[0].textContent = v[1](g); });
  }, 300);
})();
(function () { var q = new URLSearchParams(location.search).get('ic'); if (!q) return; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x.dataset.ic === q); }); })();

(function () {
  if (!window.PPSMA) return;
  window.__c8sim = function () { return window.candu6Sim && window.candu6Sim(); };
  PPSMA.sim(window.__c8sim);
  PPSMA.opt({ dig: 'dwin num' });
  function avg(a) { return (a[0] + a[1] + a[2] + a[3]) / 4; }
  PPSMA.add({ id: 'c8ps', kind: 'sp', name: '出力目標', tag: '13-12', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 1, cells: 4,
    sp: function (s) { return s.powerSet * 100; }, pv: function (s) { return s.getState().powerFrac * 100; },
    dn: function (s) { s.setPowerSet(s.powerSet - 0.01); }, up: function (s) { s.setPowerSet(s.powerSet + 0.01); } });
  PPSMA.add({ id: 'c8lz', kind: 'sp', name: 'ゾーン水位 (手動)', tag: '13-31', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 0, cells: 4,
    sp: function (s) { return (s.lzcManual != null ? s.lzcManual : s.lzc) * 100; }, pv: function (s) { return s.lzc * 100; },
    dn: function (s) { s.setLzc((s.lzcManual != null ? s.lzcManual : s.lzc) - 0.05); }, up: function (s) { s.setLzc((s.lzcManual != null ? s.lzcManual : s.lzc) + 0.05); } });
  PPSMA.add({ id: 'c8fw', name: '給水調節弁', tag: '37-11', auto: true, stroke: 20, ramp: 40,
    get: function (s) { return avg(s.feedValve); }, set: function (s, v) { var m = s.__ma || {}; for (var i = 0; i < 4; i++) { s.setFeedValve(i, v); if (m['c8fv' + i]) m['c8fv' + i].cmd = v; } },   // 4 台をそろえて動かす(各 SG の弁の指令も合わせる)
    isAuto: function (s) { return s.feedAuto; }, setAuto: function (s, on) { s.setFeedAuto(on); } });
  [0, 1, 2, 3].forEach(function (i) {
    PPSMA.add({ id: 'c8fv' + i, name: 'SG-' + (i + 1) + ' 給水弁', tag: '37-1' + (i + 2), auto: true, stroke: 20, ramp: 40,
      get: function (s) { return s.feedValve[i]; }, set: function (s, v) { s.setFeedValve(i, v); var m = s.__ma || {}; if (m.c8fw) m.c8fw.cmd = avg(s.feedValve); },
      isAuto: function (s) { return s.feedAuto; }, setAuto: function (s, on) { s.setFeedAuto(on); } });
  });
  PPSMA.add({ id: 'c8cd', name: 'CSDV', tag: '42-11', auto: true, stroke: 15, ramp: 30,
    get: function (s) { return s.csdv; }, set: function (s, v) { s.setCsdv(v); },
    isAuto: function (s) { return s.csdvAuto; }, setAuto: function (s, on) { if (on) s.setCsdvAuto(true); else s.setCsdv(s.csdv); } });
  PPSMA.add({ id: 'c8as', name: 'ASDV', tag: '42-12', stroke: 15, ramp: 30,
    get: function (s) { return s.asdv; }, set: function (s, v) { s.setAsdv(v); } });
  PPSMA.add({ id: 'c8ld', kind: 'sp', name: '負荷設定', tag: '51-21', lo: 0, hi: 800, labels: [0, 400, 800], unit: 'MW', dec: 0, cells: 4,
    sp: function (s) { return s.loadSet; }, pv: function (s) { return s.getState().elecMW; },
    dn: function (s) { s.setLoad(s.loadSet - 10); }, up: function (s) { s.setLoad(s.loadSet + 10); } });
  PPSMA.add({ id: 'c8lr', kind: 'sp', name: '負荷変化率', tag: '51-22', lo: 0, hi: 10, labels: [0, 5, 10], unit: 'MW/s', dec: 1, cells: 4,
    sp: function (s) { return s.loadRate; }, pv: function (s) { return s.loadRate; },
    dn: function (s) { s.setLoadRate(s.loadRate - 0.5); }, up: function (s) { s.setLoadRate(s.loadRate + 0.5); } });
  PPSMA.add({ id: 'c8ht', kind: 'sp', name: '加圧器ヒータ', tag: '33-12', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 0, cells: 4,
    sp: function (s) { return s.pzrHeater * 100; }, pv: function (s) { return s.pzrHeater * 100; },
    dn: function (s) { s.pzrHeaters(s.pzrHeater - 0.1); }, up: function (s) { s.pzrHeaters(s.pzrHeater + 0.1); } });
  PPSMA.add({ id: 'c8bl', name: 'ブリード弁', tag: '33-13', auto: true, stroke: 10, ramp: 30,
    get: function (s) { return s.pzrBleed; }, set: function (s, v) { s.pzrBleedSet(v); },
    isAuto: function (s) { return s.htPAuto; }, setAuto: function (s, on) { s.setHtPAuto(on); } });
})();
