/* 8号機 CANDU 6 操作盤 (engine-candu6.js を駆動する) */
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
    var test = Date.now() < testUntil, blink = (Date.now() / 500 | 0) % 2;
    for (var k in almEls) { var on = test || g.alarms[k]; if (!g.alarms[k]) delete acked[k]; var e = almEls[k]; e.className = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') : ''); if (on && !acked[k] && !test && blink) e.className = 'atile'; }
    g.pumpOn.forEach(function (o, i) { pEls[i].lamp.className = 'lamp ' + (o ? 'r' : 'g'); pEls[i].val.textContent = fmt(g.pumpRpm[i]); });
    $('wPs').textContent = fmt(g.powerSet * 100, 1);
    $('bModeN').classList.toggle('on', g.mode === 'normal'); $('bModeA').classList.toggle('on', g.mode !== 'normal');
    $('bRrsA').classList.toggle('on', g.rrsAuto); $('bRrsM').classList.toggle('on', !g.rrsAuto);
    $('wFp').textContent = g.feedPumps; $('bFwA').classList.toggle('on', sim.feedAuto); $('bFwM').classList.toggle('on', !sim.feedAuto);
    $('bCdA').classList.toggle('on', sim.csdvAuto); $('bCdM').classList.toggle('on', !sim.csdvAuto); $('wCd').firstChild.nodeValue = fmt(g.csdv * 100);
    $('tgLamp').className = 'lamp ' + (g.tgTripped ? 'g' : 'r'); $('cbLamp').className = 'lamp ' + (g.brk ? 'r' : 'g');
    $('wRpm').textContent = fmt(g.rpm) + ' rpm'; $('wLd').textContent = fmt(g.loadSet);
    $('bPzA').classList.toggle('on', sim.htPAuto); $('bPzM').classList.toggle('on', !sim.htPAuto); $('wHtP').textContent = fmt(g.htP, 2);
    $('sdcLamp').className = 'lamp ' + (g.sdcOn ? 'r' : 'g');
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
  var S = function () { return window.candu6Sim(); }, fmt = window.candu6Fmt, hms = window.candu6Hms;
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
  function f(d) { return function (x) { return fmt(x, d); }; }

  // 1 次系
  for (var L = 0; L < 2; L++) (function (L) {
    var a = L * 2, b = a + 1;
    panel('priCols', 'ループ ' + (L + 1) + ' (HTP-' + (a + 1) + '/' + (b + 1) + ', SG-' + (a + 1) + '/' + (b + 1) + ')', '31-2' + (L + 1), [
      ['HTP-' + (a + 1) + ' 回転数 rpm', function (g) { return fmt(g.pumpRpm[a]); }], ['HTP-' + (b + 1) + ' 回転数 rpm', function (g) { return fmt(g.pumpRpm[b]); }],
      ['SG-' + (a + 1) + ' 伝熱 MW', function (g) { return fmt(g.qSg[a]); }], ['SG-' + (b + 1) + ' 伝熱 MW', function (g) { return fmt(g.qSg[b]); }],
      ['入口ヘッダ ℃', function (g) { return fmt(g.tIn); }], ['出口ヘッダ ℃', function (g) { return fmt(g.tOut); }]],
      '<div class="row" style="margin-bottom:5px"><span class="lbl">HTP-' + (a + 1) + '</span><button data-a="pStart" data-i="' + a + '" class="grn">起動</button><button data-a="pStop" data-i="' + a + '">停止</button></div>' +
      '<div class="row"><span class="lbl">HTP-' + (b + 1) + '</span><button data-a="pStart" data-i="' + b + '" class="grn">起動</button><button data-a="pStop" data-i="' + b + '">停止</button></div>',
      '1 ループ 190 チャネル。冷却材は炉心を 2 回通る 8 の字流れ (炉心の片側ずつ逆向き)。');
  })(L);
  panel('priCols', '炉心・加圧器・減速材', '33-21', [
    ['燃料 平均 ℃', function (g) { return fmt(g.tFuel); }], ['冷却材 平均 ℃', function (g) { return fmt(g.tCool, 1); }], ['出口 乾き度 %', function (g) { return fmt(g.void * 100, 1); }],
    ['1 次 流量 %', function (g) { return fmt(g.flowFrac * 100, 1); }], ['1 次 圧力 MPa', function (g) { return fmt(g.htP, 2); }], ['加圧器 水位 %', function (g) { return fmt(g.pzrLevel * 100, 0); }],
    ['ヒータ / ブリード %', function (g) { return fmt(g.pzrHeater * 100) + ' / ' + fmt(g.pzrBleed * 100); }], ['減速材 温度 ℃', function (g) { return fmt(g.tMod, 1); }],
    ['停止時冷却', function (g) { return g.sdcOn ? '運転' : '停止'; }]],
    '<div class="row" style="margin-bottom:5px"><span class="lbl">加圧器</span><button data-a="pzA" class="grn">自動</button><button data-a="pzM">手動</button><button data-a="htDn">ヒータ −</button><button data-a="htUp">＋</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">ブリード</span><button data-a="blDn">−</button><button data-a="blUp">＋</button><span class="lbl">SDC</span><button data-a="sdcOn" class="grn">入</button><button data-a="sdcOff">切</button></div><div class="row"><span class="lbl">減速材浄化</span><button data-a="purOn" class="grn">入</button><button data-a="purOff">切</button></div>',
    '減速材 (重水, ほぼ大気圧) は燃料チャネルの外のカランドリアに入っていて、別の系統で 69 ℃ 前後に冷やす (推定)。熱出力の約 5% が減速材に入る。');

  // SG・給水
  for (var k = 0; k < 4; k++) (function (k) {
    panel('sgCols', 'SG-' + (k + 1), '36-2' + (k + 1), [
      ['水位 (制御水位から) m', function (g) { return fmt(g.sgLevel[k], 2); }], ['伝熱 MW', function (g) { return fmt(g.qSg[k]); }],
      ['給水弁 開度 %', function (g) { return fmt(g.feedValve[k] * 100, 0); }], ['蒸気圧 MPa', function (g) { return fmt(g.steamP, 2); }]],
      '<div class="row"><span class="lbl">給水弁</span><button data-a="fvDn" data-i="' + k + '">−5</button><button data-a="fvUp" data-i="' + k + '">＋5</button></div>',
      k === 0 ? '給水は 3 要素制御 (蒸気流量・給水流量・水位)。手動にすると 4 基とも手動になる。' : null);
  })(k);

  // タービン
  panel('tbCols', 'タービン (飽和蒸気・4 極 1800 rpm)', '51-21', [
    ['回転数 rpm', function (g) { return fmt(g.rpm); }], ['速度目標 / 基準 rpm', function (g) { return fmt(g.speedTarget) + ' / ' + fmt(g.rpmRef); }], ['昇速率 rpm/s', function (g) { return fmt(g.accel, 1); }],
    ['ガバナ弁 %', function (g) { return fmt(g.gv * 100, 1); }], ['主蒸気 圧力 MPa', function (g) { return fmt(g.steamP, 2); }], ['主蒸気 温度 ℃', function (g) { return fmt(g.steamT, 0); }], ['状態', function (g) { return g.tgTripped ? 'トリップ' : '運転'; }]],
    '<div class="row" style="margin-bottom:5px"><button data-a="tgReset" class="grn">TG 復帰</button><button data-a="tgTrip" class="drk">TG トリップ</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">速度目標</span><button data-a="spd0">0</button><button data-a="spd900">900</button><button data-a="spd1800">1800</button></div><div class="row"><span class="lbl">昇速率</span><button data-a="acDn">−1</button><button data-a="acUp">＋1</button></div>',
    '並列前はガバナが速度目標を追う。遮断器は 1800 ±9 rpm で投入でき、初負荷 5% をとる。回転数・初負荷は推定。');
  panel('tbCols', '発電機・負荷', '54-21', [
    ['電気出力 MW', function (g) { return fmt(g.elecMW); }], ['負荷設定 MW', function (g) { return fmt(g.loadSet); }], ['負荷基準 MW', function (g) { return fmt(g.loadRef); }],
    ['負荷変化率 MW/s', function (g) { return fmt(g.loadRate, 1); }], ['遮断器', function (g) { return g.brk ? '入' : '切'; }], ['運転モード', function (g) { return g.mode === 'normal' ? '通常' : '代替'; }]],
    '<div class="row" style="margin-bottom:5px"><button data-a="cbOn" class="grn">遮断器 入</button><button data-a="cbOff">切</button><button data-a="modeN">通常</button><button data-a="modeA">代替</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">負荷</span><button data-a="ldDn50">−50</button><button data-a="ldDn">−10</button><button data-a="ldUp">＋10</button><button data-a="ldUp50">＋50</button></div><div class="row"><span class="lbl">変化率</span><button data-a="lrDn">−</button><button data-a="lrUp">＋</button></div>',
    '通常モード: 原子炉がタービンに追従 (主蒸気圧を保つよう RRS の出力目標が動く)。代替モード: タービンが原子炉に追従 (ガバナ弁が主蒸気圧を保つ)。主蒸気圧が 0.35 MPa 以上下がると負荷を戻す。');
  panel('tbCols', '復水器・蒸気放出', '42-21', [
    ['真空 kPa', function (g) { return fmt(g.vacuum); }], ['CSDV 開度 %', function (g) { return fmt(g.csdv * 100); }], ['ASDV 開度 %', function (g) { return fmt(g.asdv * 100); }],
    ['給水ポンプ 台数', function (g) { return g.feedPumps; }], ['給水流量 kg/s', function (g) { return fmt(g.feedFlow); }], ['主蒸気流量 kg/s', function (g) { return fmt(g.steamFlow); }]],
    '<div class="row" style="margin-bottom:5px"><span class="lbl">CSDV</span><button data-a="cdA">自動</button><button data-a="cdM">手動</button><button data-a="cdDn">−</button><button data-a="cdUp">＋</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">ASDV</span><button data-a="asDn">−</button><button data-a="asUp">＋</button></div><div class="row"><span class="lbl">循環水</span><button data-a="cwOn" class="grn">入</button><button data-a="cwOff">切</button><span class="lbl">給水ポンプ</span><button data-a="fpDn">−</button><button data-a="fpUp">＋</button></div>',
    'CSDV (復水器への蒸気放出弁) 70%、ASDV (大気放出弁) 10%。容量は推定。');

  // 核計装・反応度
  var zb = $('zbar'), zl = $('zlab'), zi = [];
  for (var z = 0; z < 14; z++) { var e = document.createElement('i'); zb.appendChild(e); zi.push(e); zl.insertAdjacentHTML('beforeend', '<span>' + (z + 1) + '</span>'); }
  function devRows(box, n, name, act) {
    var out = [];
    for (var j = 0; j < n; j++) {
      var r = document.createElement('div'); r.className = 'vstrip';
      r.innerHTML = '<span class="lb">' + name + (j + 1) + '</span><div class="rodbar"><i></i></div>' + (act ? '<button data-a="adjIn" data-i="' + j + '" class="sbtn">入</button><button data-a="adjOut" data-i="' + j + '" class="sbtn">抜</button>' : '');
      if (act) r.style.gridTemplateColumns = '40px 1fr 30px 30px';
      $(box).appendChild(r); out.push(r.querySelector('i'));
    }
    return out;
  }
  var adjI = devRows('adjRows', 7, 'B', true), mcaI = devRows('mcaRows', 4, 'M', false);
  var nisV = [['出力 %', function (g) { return fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 5 : 2); }], ['出力目標 / 追従値 %', function (g) { return fmt(g.powerSet * 100, 1) + ' / ' + fmt(g.powerTarget * 100, g.powerTarget < 0.01 ? 4 : 1); }],
    ['対数率 %/s', function (g) { return fmt(g.logRate, 2); }], ['Xe-135 (定格平衡比)', function (g) { return fmt(g.xeRel, 3); }], ['I-135 (定格平衡比)', function (g) { return fmt(g.iRel, 3); }], ['崩壊熱 %', function (g) { return fmt(g.decayFrac * 100, 2); }]];
  var rhoV = [['反応度装置', 'device'], ['Xe', 'xe'], ['燃料温度', 'fuel'], ['冷却材温度', 'cool'], ['ボイド', 'void'], ['減速材温度', 'mod'], ['合計', 'total']];
  $('nisVals').innerHTML = nisV.map(function (r) { return '<div class="vgrid"><span class="lbl">' + r[0] + '</span><div class="dwin num"><span>0</span></div></div>'; }).join('');
  $('rhoVals').innerHTML = rhoV.map(function (r) { return '<div class="vgrid"><span class="lbl">' + r[0] + '</span><div class="dwin num"><span>0</span></div></div>'; }).join('') +
    '<div class="vgrid"><span class="lbl">保証停止 (減速材の毒物)</span><div class="dwin num"><span>0</span></div></div>';
  var nisLog = $('nisLog'), nx = nisLog.getContext('2d'), nh = [], lastN = -1;
  function drawLog() {
    var w = nisLog.width, h = nisLog.height; nx.fillStyle = '#0b0e0b'; nx.fillRect(0, 0, w, h);
    nx.strokeStyle = '#2b3a2b'; nx.fillStyle = '#7e9a7e'; nx.font = '10px monospace';
    for (var d = 0; d <= 9; d++) { var y = h - d / 9 * h; nx.beginPath(); nx.moveTo(0, y); nx.lineTo(w, y); nx.stroke(); nx.fillText('1e' + (d - 8), 2, y - 2); }
    nx.strokeStyle = '#9fe870'; nx.lineWidth = 1.6; nx.beginPath();
    nh.forEach(function (p, i) { var x = w - (nh.length - 1 - i) * (w / 300), y = h - (Math.log10(Math.max(p[0], 1e-8)) + 8) / 9 * h; i ? nx.lineTo(x, y) : nx.moveTo(x, y); }); nx.stroke();
    nx.strokeStyle = '#e8a33a'; nx.beginPath();
    nh.forEach(function (p, i) { var x = w - (nh.length - 1 - i) * (w / 300), y = h - p[1] / 2.5 * h; i ? nx.lineTo(x, y) : nx.moveTo(x, y); }); nx.stroke(); nx.lineWidth = 1;
    nx.fillStyle = '#9fe870'; nx.fillText('中性子出力 (対数)', w - 120, 12); nx.fillStyle = '#e8a33a'; nx.fillText('Xe (0〜2.5)', w - 120, 24);
  }

  // 停止系
  var P1 = [['中性子 過出力 (ROP)', '122 %', function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; }, function (g) { return g.powerFrac > 1.1; }],
    ['対数率 高', '10 %/s', function (g) { return fmt(g.logRate, 2) + ' %/s'; }, function (g) { return g.logRate > 5; }],
    ['1 次圧 高', '10.7 MPa', function (g) { return fmt(g.htP, 2) + ' MPa'; }, function (g) { return g.htP > 10.3; }],
    ['1 次圧 低', '8.6 MPa', function (g) { return fmt(g.htP, 2) + ' MPa'; }, function (g) { return g.htP < 9.2 && g.tCool > 200; }],
    ['1 次流量 低', '70 %', function (g) { return fmt(g.flowFrac * 100, 0) + ' %'; }, function (g) { return g.flowFrac < 0.8 && g.powerFrac > 0.1; }],
    ['SG 水位 低', '−1.2 m', function (g) { return fmt(Math.min.apply(null, g.sgLevel), 2) + ' m'; }, function (g) { return Math.min.apply(null, g.sgLevel) < -0.6; }],
    ['加圧器 水位 低', '8 %', function (g) { return fmt(g.pzrLevel * 100, 0) + ' %'; }, function (g) { return g.pzrLevel < 0.15; }]];
  var P2 = [['中性子 過出力', '125 %', function (g) { return fmt(g.powerFrac * 100, 1) + ' %'; }, function (g) { return g.powerFrac > 1.1; }],
    ['対数率 高', '15 %/s', function (g) { return fmt(g.logRate, 2) + ' %/s'; }, function (g) { return g.logRate > 8; }],
    ['1 次圧 高', '11.0 MPa', function (g) { return fmt(g.htP, 2) + ' MPa'; }, function (g) { return g.htP > 10.5; }],
    ['1 次圧 低', '7.0 MPa', function (g) { return fmt(g.htP, 2) + ' MPa'; }, function (g) { return g.htP < 8 && g.tCool > 200; }],
    ['SG 水位 低低', '−1.6 m', function (g) { return fmt(Math.min.apply(null, g.sgLevel), 2) + ' m'; }, function (g) { return Math.min.apply(null, g.sgLevel) < -1.0; }]];
  function protTbl(box, rows, extra) {
    $(box).innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#33373a;color:#fff"><th style="text-align:left;padding:3px">条件</th><th>設定</th><th>現在値</th><th>状態</th></tr>' +
      rows.map(function (r) { return '<tr style="border-bottom:1px solid #b9b29a"><td style="padding:5px 3px;font-weight:700">' + r[0] + '</td><td class="num" style="text-align:center">' + r[1] + '</td><td class="num" style="text-align:center"></td><td style="text-align:center"><span class="lamp"></span></td></tr>'; }).join('') + '</table>' + extra;
  }
  protTbl('prot1', P1, '<div class="row" style="margin-top:10px"><span class="lbl">停止棒 挿入 %</span><div class="dwin num" style="width:70px" id="s1Pos">0</div><button data-a="rst1">SDS1 復帰</button></div>');
  protTbl('prot2', P2, '<div class="row" style="margin-top:10px"><span class="lbl">毒物 (相対)</span><div class="dwin num" style="width:70px" id="s2Pos">0</div><button data-a="sds2" class="drk">SDS2 手動</button><button data-a="rst2">SDS2 復帰</button><button data-a="purOn">減速材浄化 入</button></div>');
  function updProt(box, rows, g, tripped) {
    var tr = $(box).querySelectorAll('tr');
    rows.forEach(function (r, i) { var c = tr[i + 1].children; c[2].textContent = r[2](g); c[3].firstChild.className = 'lamp ' + (tripped ? 'r' : r[3](g) ? 'y' : 'g'); });
  }

  // 記録・保守
  var PENS = [['中性子出力 %', '#c22e1f', 0, 120, function (g) { return g.powerFrac * 100; }], ['出口ヘッダ ℃', '#2456a8', 200, 330, function (g) { return g.tOut; }],
    ['1 次圧 MPa', '#5c8fd6', 6, 12, function (g) { return g.htP; }], ['主蒸気圧 MPa', '#2e7d32', 0, 6, function (g) { return g.steamP; }],
    ['電気出力 MW', '#7b4fa0', 0, 800, function (g) { return g.elecMW; }], ['LZC 水位 %', '#b8860b', 0, 100, function (g) { return g.lzc * 100; }]];
  $('recLeg').innerHTML = PENS.map(function (p) { return '<span style="color:' + p[1] + ';font-weight:700">■ ' + p[0] + ' (' + p[2] + '–' + p[3] + ')</span>'; }).join('');
  var rh = [], cv = $('recBig'), rx = cv.getContext('2d'), lastR = -1;
  function drawBig() {
    var w = cv.width, h = cv.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a';
    for (var q = 1; q < 10; q++) { rx.beginPath(); rx.moveTo(0, h * q / 10); rx.lineTo(w, h * q / 10); rx.stroke(); }
    for (q = 1; q < 12; q++) { rx.beginPath(); rx.moveTo(w * q / 12, 0); rx.lineTo(w * q / 12, h); rx.stroke(); }
    PENS.forEach(function (p, j) { rx.strokeStyle = p[1]; rx.lineWidth = 1.6; rx.beginPath(); rh.forEach(function (r, i) { var x = w - (rh.length - 1 - i) * (w / 360), y = h - Math.max(0, Math.min(1, (r[j] - p[2]) / (p[3] - p[2]))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke(); });
    rx.lineWidth = 1;
  }
  var KEY = 'pps_candu6_slot_';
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
      g.lzcZone.forEach(function (v, i) { zi[i].style.height = (v * 100) + '%'; });
      g.adjBank.forEach(function (v, i) { adjI[i].style.width = (v * 100) + '%'; }); g.mca.forEach(function (v, i) { mcaI[i].style.width = (v * 100) + '%'; });
      var nv = $('nisVals').querySelectorAll('.dwin span'); nisV.forEach(function (r, i) { nv[i].textContent = r[1](g); });
      var rv = $('rhoVals').querySelectorAll('.dwin span'); rhoV.forEach(function (r, i) { rv[i].textContent = fmt(g.rhoMk[r[1]], 2); }); rv[rhoV.length].textContent = fmt(g.modPoison * 100, 0) + ' %';
      drawLog();
    }
    if (vis('safTab')) { updProt('prot1', P1, g, g.sds1Tripped); updProt('prot2', P2, g, g.sds2Tripped); $('s1Pos').textContent = fmt(g.sds1 * 100); $('s2Pos').textContent = fmt(g.sds2, 2); }
    if (vis('recTab')) { drawBig(); $('evlogBig').innerHTML = g.events.slice().reverse().map(function (ev) { return hms(ev.t) + ' ' + ev.msg; }).join('<br>'); }
  }, 250);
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
