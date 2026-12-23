/* 4号機 タブの指示計: 主操作盤 21-01 と同じ横長の指示計(札・名前・目盛・数字の窓)。範囲が無い物(状態・台数)は数字の窓だけ */
(function () {
  'use strict';
  var RANGE = [[/回転数 rpm/, 0, 1100], [/タービン.*回転数|^回転数 rpm$/, 0, 1100], [/IHX 出口|2 次 出口|炉出口/, 300, 650], [/SG 出口|2 次 入口|炉入口/, 250, 450],
    [/炉心出口/, 300, 700], [/伝熱 MW/, 0, 800], [/保有量 %/, 0, 120], [/水素計/, 0, 1], [/圧力 MPa/, 0, 18], [/温度 ℃/, 0, 550],
    [/流量 kg\/s/, 0, 1000], [/調節弁 %|開度 %|加減弁 %|真空 %/, 0, 100], [/1 次 流量 %/, 0, 120], [/Na 液位 mm/, -500, 500], [/カバーガス MPa/, 0, 0.1],
    [/出力 MW|負荷設定 MW/, 0, 1000], [/周波数 Hz/, 48, 52]];
  var seq = {};
  window.__b7row = function (label) {
    var m = /^(.*?)\s*([^\s]*[a-zA-Z℃%][^\s]*)?$/.exec(label), nm = label, un = '';
    var parts = label.split(' '), last = parts[parts.length - 1];
    if (/^(℃|%|MW|MPa|rpm|kg\/s|ppm|mm|Hz)$/.test(last)) { un = last; nm = parts.slice(0, -1).join(' '); }
    var rg = null; RANGE.some(function (r) { if (r[0].test(label)) { rg = r; return true; } return false; });
    var lo = rg ? rg[1] : null, hi = rg ? rg[2] : null;
    var sc = rg ? '<div class="scale"><div class="ptr"></div></div>' : '<div></div>';
    return '<div class="strip b7s"' + (rg ? ' data-lo="' + lo + '" data-hi="' + hi + '"' : '') + '><span class="lb">' + nm + '</span>' + sc + '<div class="dwin num"><span>0</span><small>' + un + '</small></div></div>';
  };
  setInterval(function () {
    [].forEach.call(document.querySelectorAll('.b7s[data-lo]'), function (r) {
      if (!r.offsetParent) return;
      var v = parseFloat((r.querySelector('.dwin span').textContent || '').replace(/,/g, '')); if (!isFinite(v)) return;
      var lo = +r.dataset.lo, hi = +r.dataset.hi, f = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
      r.querySelector('.ptr').style.left = (f * 100) + '%';
    });
  }, 250);
  // タブの記録計(下の段)。主操作盤 42-11 と同じ紙・格子
  window.__b7tabRec = function (tabId, tag, pens) {
    var tab = document.getElementById(tabId); if (!tab) return;
    var p = document.createElement('div'); p.className = 'panel b7rec';
    p.innerHTML = '<div class="phead"><span class="t">記録計</span><span class="tagno">' + tag + '</span></div><canvas width="1200" height="150"></canvas><div class="b7leg">' +
      pens.map(function (q) { return '<span style="color:' + q[1] + '">■ ' + q[0] + '</span>'; }).join('') + '</div>';
    tab.appendChild(p);
    var c = p.querySelector('canvas'), x = c.getContext('2d'), hist = [];
    setInterval(function () {
      var s = window.bn800Sim && window.bn800Sim(); if (!s) return; var g = s.getState();
      hist.push(pens.map(function (q) { return (q[4](g) - q[2]) / (q[3] - q[2]); })); if (hist.length > 600) hist.shift();
      if (!tab.offsetParent && tab.style.display === 'none') return;
      var w = c.width, h = c.height; x.fillStyle = '#ddd6bd'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b9b29a'; x.lineWidth = 1;
      for (var k = 1; k < 5; k++) { x.beginPath(); x.moveTo(0, h * k / 5); x.lineTo(w, h * k / 5); x.stroke(); }
      for (k = 1; k < 12; k++) { x.beginPath(); x.moveTo(w * k / 12, 0); x.lineTo(w * k / 12, h); x.stroke(); }
      pens.forEach(function (q, j) { x.strokeStyle = q[1]; x.lineWidth = 1.6; x.beginPath();
        hist.forEach(function (r, i) { var xx = w - (hist.length - 1 - i) * (w / 600), y = h - Math.max(0, Math.min(1, r[j])) * h; i ? x.lineTo(xx, y) : x.moveTo(xx, y); }); x.stroke(); });
    }, 1000);
  };
})();
/* 4号機 BN-800 主操作盤 (engine-bn800.js を駆動する) */
(function () {
  'use strict';
  var B = window.PowerPlantSimBN800;
  var $ = function (id) { return document.getElementById(id); };
  window.__b7sim = function () { return sim; };
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return q && /^(rated|hotStandby|hotZero|cold)$/.test(q) ? q : 'rated'; })(), sim = B.createSimulator(icId), rate = 1, simT = 0;
  var hist = [];

  function fmt(v, d) { return (isFinite(v) ? v : 0).toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }

  // ---------------- 指示 (帯指示計)
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 110, 1],
    ['21-11', '炉入口 Na', '℃', 250, 450, function (g) { return g.tIn; }, 375, 0],
    ['21-12', '炉出口 Na', '℃', 300, 650, function (g) { return g.tOut; }, 575, 0],
    ['21-13', '燃料 平均', '℃', 0, 2500, function (g) { return g.tFuel; }, 2200, 0],
    ['31-11', '1 次 流量', '%', 0, 120, function (g) { return g.flowFrac * 100; }, null, 1],
    ['41-11', '主蒸気 圧力', 'MPa', 0, 18, function (g) { return g.steamP; }, 16, 2],
    ['41-12', '主蒸気 温度', '℃', 0, 550, function (g) { return g.steamT; }, null, 0],
    ['51-11', '電気出力', 'MW', 0, 1000, function (g) { return g.elecMW; }, null, 0]
  ];
  var stripEls = [];
  STRIPS.forEach(function (s) {
    var row = document.createElement('div'); row.className = 'strip';
    var rz = s[6] != null ? '<div class="rz" style="left:' + ((s[6] - s[3]) / (s[4] - s[3]) * 100) + '%;right:0"></div>' : '';
    row.innerHTML = '<span class="tg">' + s[0] + '</span><span class="lb">' + s[1] + '</span><div class="scale">' + rz + '<div class="ptr"></div></div><div class="dwin num"><span>0</span><small>' + s[2] + '</small></div>';
    $('strips').appendChild(row);
    stripEls.push({ ptr: row.querySelector('.ptr'), val: row.querySelector('.dwin span') });
  });

  // ---------------- 警報
  var ALARMS = [
    ['N_HI', '出力 高'], ['N_HIHI', '出力 高高'], ['PERIOD', '周期 短'], ['PERIOD_HIHI', '周期 短短'],
    ['T_OUT_HI', '炉出口温度 高'], ['T_OUT_HIHI', '炉出口 高高'], ['T_IN_HI', '炉入口温度 高'], ['FLOW_LO', '1次流量 低'],
    ['PUMP_TRIP', 'ГЦН 停止'], ['NA_LVL_LO', 'Na液位 低'], ['NA_LVL_HI', 'Na液位 高'], ['COVER_HI', 'カバーガス 高'],
    ['SG_H2', 'SG水素 高'], ['SG_H2_HIHI', 'SG水素 高高'], ['STEAM_P_HI', '主蒸気圧 高'], ['STEAM_P_LO', '主蒸気圧 低'],
    ['SV', '安全弁 吹出'], ['TG_TRIP', 'TG トリップ'], ['VAC_LO', '真空 低'], ['FEED_LO', '給水 不足'],
    ['NA_FREEZE', 'Na凍結 注意'], ['PAZ', '浮遊棒 落下'], ['AZ', 'АЗ 作動'], ['AP', 'АП 出力降下'],
    ['NA_FIRE', 'Na 火災'], ['NA_LEAK2', '2次Na 漏えい']
  ];
  var HEAVY = { N_HIHI: 1, PERIOD_HIHI: 1, T_OUT_HIHI: 1, SG_H2_HIHI: 1, AZ: 1, PAZ: 1, NA_LVL_LO: 1, NA_FIRE: 1, NA_LEAK2: 1 };
  var almEls = {}, acked = {}, testUntil = 0;
  ALARMS.forEach(function (a) {
    var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d;
  });
  $('almAck').onclick = function () { var g = sim.getState(); for (var k in almEls) if (g.alarms[k] || (k === 'AP' && sim.setback)) acked[k] = 1; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- ポンプ
  function pumpRows(box, two) {
    for (var i = 0; i < 3; i++) (function (i) {
      var r = document.createElement('div'); r.className = 'pumprow';
      r.innerHTML = '<span class="nm">' + (two ? 'ГЦН-2-' : 'ГЦН-1-') + (i + 1) + '</span><span class="lamp" id="b7p' + (two ? 2 : 1) + i + '"></span><button class="grn">起動</button><button>停止</button><div class="dwin num"><span>0</span><small>rpm</small></div>';
      var b = r.querySelectorAll('button');
      b[0].onclick = function () { two ? sim.pump2Start(i) : sim.pumpStart(i); };
      b[1].onclick = function () { two ? sim.pump2Stop(i) : sim.pumpStop(i); };
      box.appendChild(r);
      (two ? p2 : p1).push({ lamp: r.querySelector('.lamp'), val: r.querySelector('.dwin span') });
    })(i);
  }
  var p1 = [], p2 = [];
  pumpRows($('p1Ops'), false); pumpRows($('p2Ops'), true);

  // ---------------- 制御棒
  $('ksIn').onclick = function () { sim.commandKS(1); };
  $('ksOut').onclick = function () { sim.commandKS(0); };
  $('ksStop').onclick = function () { sim.commandKS(sim.ks); };
  Array.prototype.forEach.call(document.querySelectorAll('.spd'), function (b) {
    b.onclick = function () { sim.setRodSpeed(b.dataset.s); document.querySelectorAll('.spd').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  $('rsAuto').onclick = function () { sim.setRsAuto(true); };
  $('rsMan').onclick = function () { sim.setRsAuto(false); };
  $('rsIn').onclick = function () { sim.commandRS(Math.min(1, sim.rs + 0.05)); };
  $('rsOut').onclick = function () { sim.commandRS(Math.max(0, sim.rs - 0.05)); };

  // ---------------- 給水・蒸気・TG
  $('fpDn').onclick = function () { sim.feedPumps(sim.feedOn - 1); };
  $('fpUp').onclick = function () { sim.feedPumps(sim.feedOn + 1); };
  $('fwAuto').onclick = function () { sim.setFeedAuto(true); };
  $('fwMan').onclick = function () { sim.setFeedAuto(false); };
  $('byAuto').onclick = function () { sim.setBypassAuto(true); };
  $('byMan').onclick = function () { sim.setBypassAuto(false); };
  $('cwOn').onclick = function () { sim.setCW(true); };
  $('cwOff').onclick = function () { sim.setCW(false); };
  $('tgReset').onclick = function () { sim.tgReset(); };
  $('tgTrip').onclick = function () { sim.tgTrip('手動'); };
  $('cbOn').onclick = function () { sim.breaker(true); };
  $('cbOff').onclick = function () { sim.breaker(false); };

  // ---------------- АЗ・AHX・SG 隔離
  $('azCover').onclick = function () { $('azCover').classList.add('open'); $('azBtn').hidden = false; setTimeout(function () { $('azCover').classList.remove('open'); $('azBtn').hidden = true; }, 8000); };
  $('azBtn').onclick = function () { sim.scram('手動'); };
  $('azReset').onclick = function () { sim.azReset(); };
  var ahxEls = [], sgEls = [];
  [0, 1].forEach(function (i) {
    var w = document.createElement('span'); w.className = 'row';
    w.innerHTML = '<span class="lbl">AHX-' + (i + 1) + '</span><span class="lamp" id="b7ahxm' + i + '"></span><button class="grn">起動</button><button>停止</button><span class="lbl">ダンパ</span><div class="dwin num" style="width:40px"><span>0</span></div>';
    var b = w.querySelectorAll('button');
    b[0].onclick = function () { sim.ahxSet(i, true); }; b[1].onclick = function () { sim.ahxSet(i, false); };
    $('ahxOps').appendChild(w); ahxEls.push({ lamp: w.querySelector('.lamp'), val: w.querySelector('.dwin span') });
  });
  [0, 1, 2].forEach(function (i) {
    var w = document.createElement('span'); w.className = 'row';
    w.innerHTML = '<span class="lbl">SG-' + (i + 1) + '</span><span class="lamp"></span><button class="drk">隔離</button><div class="dwin num" style="width:36px"><span>0</span></div>';
    w.querySelector('button').onclick = function () { sim.sgIsolate(i); };
    $('sgOps').appendChild(w); sgEls.push({ lamp: w.querySelector('.lamp'), val: w.querySelector('.dwin span') });
  });

  // ---------------- 設定 (初期条件)・模擬速度
  $('setBtn').onclick = function () { $('setPop').hidden = !$('setPop').hidden; };
  Array.prototype.forEach.call(document.querySelectorAll('.icbtn'), function (b) {
    b.onclick = function () { icId = b.dataset.ic; sim = B.createSimulator(icId); hist = []; simT = 0; acked = {}; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.rateBtn'), function (b) {
    b.onclick = function () { rate = +b.dataset.r; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });

  // ---------------- 炉心図 (565 体を六角配列で。色は出力の径方向分布)
  var cm = $('coreMap'), cx = cm.getContext('2d'), cells = [];
  (function () {
    var R = 14;   // 六角の環数 (1 + 3R(R+1) ≈ 631。外周を落として 565 にする)
    for (var q = -R; q <= R; q++) for (var r = -R; r <= R; r++) {
      var s = -q - r; if (Math.abs(s) > R) continue;
      var ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      cells.push({ x: (q + r / 2), y: r * 0.866, ring: ring });
    }
    cells.sort(function (a, b) { return a.ring - b.ring; }); cells = cells.slice(0, 565);
  })();
  function drawCore(g) {
    var w = cm.width, h = cm.height; cx.fillStyle = '#565b54'; cx.fillRect(0, 0, w, h);
    var sc = 5.8;
    cells.forEach(function (c) {
      var f = c.ring <= 8 ? 1.05 - c.ring * 0.012 : (c.ring <= 11 ? 0.85 - (c.ring - 9) * 0.05 : 0.15);   // 低濃縮・中濃縮・高濃縮ゾーン / ブランケット (推定の形)
      var p = f * g.powerFrac;
      var col = c.ring > 11 ? '#6d7a86' : (p > 0.95 ? '#c25e1e' : p > 0.75 ? '#cf8433' : p > 0.4 ? '#c9b458' : '#8b957f');
      cx.fillStyle = col; cx.beginPath(); cx.arc(w / 2 + c.x * sc, h / 2 + c.y * sc, sc * 0.45, 0, 6.3); cx.fill();
    });
  }

  // ---------------- 記録計
  var rc = $('rec'), rx = rc.getContext('2d');
  function drawRec() {
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h);
    rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    var pens = [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 300) / 350; }], ['#2e7d32', function (p) { return p.p / 18; }]];
    pens.forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); });
      rx.stroke();
    });
  }

  // 押ボタンの光り方 (panel-std.js・pump-am.js がこの class を読む): 運転 = r、回り上がり = r blink、惰性で回り下がり = r blink dn、停止 = 印なし
  function pumpLamp(on, rpm, rated) { return 'lamp' + (on ? (rpm < rated * 0.9 ? ' r blink' : ' r') : (rpm > rated * 0.03 ? ' r blink dn' : '')); }

  // ---------------- 表示更新
  function render() {
    var g = sim.getState();
    $('hMWe').textContent = fmt(g.elecMW); $('hMWt').textContent = fmt(g.powerFrac * 2100); $('hLoad').textContent = fmt(sim.loadSet);
    var tt = Math.floor(simT); $('hClock').textContent = [tt / 3600 | 0, (tt / 60 | 0) % 60, tt % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':');
    $('tabStat').textContent = '1次 ' + fmt(g.tIn) + '/' + fmt(g.tOut) + ' ℃  主蒸気 ' + fmt(g.steamP, 2) + ' MPa';
    $('wPow').textContent = fmt(g.powerFrac * 100, 1);
    $('wPer').textContent = g.period > 0 && g.period < 9999 ? fmt(g.period, 0) : '∞';
    $('wRho').textContent = fmt(g.rhoPcm.total, 0); $('wLvl').textContent = fmt(g.naLevelMm, 0);
    $('wDop').textContent = fmt(g.rhoPcm.doppler, 0); $('wNaR').textContent = fmt(g.rhoPcm.na, 0); $('wExp').textContent = fmt(g.rhoPcm.axial + g.rhoPcm.radial, 0);
    $('barKS').style.width = (g.ks * 100) + '%'; $('barRS').style.width = (g.rs * 100) + '%'; $('barAZ').style.width = (g.az * 100) + '%'; $('barPAZ').style.width = (g.paz * 100) + '%';
    STRIPS.forEach(function (s, i) { var v = s[5](g); stripEls[i].ptr.style.left = Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)) + '%'; stripEls[i].val.textContent = fmt(v, s[7]); });
    var test = Date.now() < testUntil;
    var al = Object.assign({}, g.alarms, { AP: !!sim.setback });
    for (var k in almEls) {
      var on = test || al[k]; if (!al[k]) delete acked[k];
      var e = almEls[k], ac = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') + (!acked[k] && !test ? ' blink' : '') : '');   // 点滅は CSS (panel-std.css)。印は消さない (最初の警報・手順書を開く仕組みが読む)
      if (e.className !== ac) e.className = ac;
    }
    g.pumpOn.forEach(function (o, i) { p1[i].lamp.className = pumpLamp(o, g.pumpRpm[i] - (!o && sim.ponyOn[i] ? 250 : 0), sim.pumpRpmSet[i]); p1[i].val.textContent = fmt(g.pumpRpm[i]); });
    g.pump2On.forEach(function (o, i) { p2[i].lamp.className = pumpLamp(o, g.pump2Rpm[i], sim.pump2RpmSet[i]); p2[i].val.textContent = fmt(g.pump2Rpm[i]); });
    $('wFp').textContent = g.feedOn; $('fwAuto').classList.toggle('on', sim.feedAuto); $('fwMan').classList.toggle('on', !sim.feedAuto);
    $('byAuto').classList.toggle('on', sim.bypassAuto); $('byMan').classList.toggle('on', !sim.bypassAuto); $('wBy').firstChild.nodeValue = fmt(g.bypass * 100);
    $('rsAuto').classList.toggle('on', g.rsAuto); $('rsMan').classList.toggle('on', !g.rsAuto);
    $('tgLamp').className = 'lamp ' + (g.tgTripped ? 'g' : 'r'); $('cbLamp').className = 'lamp ' + (g.brk ? 'r' : 'g');
    $('wRpm').textContent = fmt(g.rpm) + ' rpm'; $('wTv').textContent = fmt(g.tv * 100, 1); $('wVac').textContent = fmt(g.vacuum);
    ahxEls.forEach(function (e, i) { e.lamp.className = 'lamp' + (g.ahx[i] ? ' r' : ''); e.val.textContent = fmt(g.ahxDamper[i] * 100); });
    sgEls.forEach(function (e, i) { e.lamp.className = 'lamp ' + (g.sgIsolated[i] ? 'y' : 'g'); e.val.textContent = fmt(g.h2Sg[i], 2); });
    $('evlog').innerHTML = g.events.slice(-5).reverse().map(function (ev) { var t = Math.floor(ev.t || 0); return ('0' + (t / 3600 | 0)).slice(-2) + ':' + ('0' + ((t / 60 | 0) % 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2) + ' ' + ev.msg; }).join('<br>');
    drawCore(g); drawRec();
  }

  var acc = 0, last = performance.now();
  function loop(now) {
    var dt = Math.min(0.5, (now - last) / 1000); last = now;
    if (rate > 0) {
      sim.step(dt, rate); simT = sim.t; acc += dt * rate;
      if (acc >= 2) { acc = 0; var g = sim.getState(); hist.push({ n: g.powerFrac * 100, t: g.tOut, p: g.steamP }); if (hist.length > 300) hist.shift(); }
    }
    render(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.bn800Sim = function () { return sim; };
})();

/* ---------------- 系統盤 (1 次・2 次・水蒸気系の系統図。値は実時間) */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', svg = document.getElementById('sysSvg');
  function el(tag, a, txt) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
  function pipe(d, cls) { return el('path', { d: d, fill: 'none', stroke: '#9aa0a4', 'stroke-width': 6, 'stroke-linejoin': 'round', 'class': cls || '' }); }
  function label(x, y, t, c) { return el('text', { x: x, y: y, fill: c || '#e8e6da', 'font-size': 12, 'font-weight': 700 }, t); }
  var vals = [];
  function val(x, y, unit, f, w) {
    el('rect', { x: x, y: y, width: w || 78, height: 18, fill: '#0b0e0b', stroke: '#5b6063' });
    var t = el('text', { x: x + (w || 78) - 4, y: y + 14, fill: '#dce8c8', 'font-size': 12, 'text-anchor': 'end', 'font-family': 'Consolas,monospace' }, '');
    vals.push({ t: t, f: f, u: unit });
  }
  function tcol(T) { var k = Math.max(0, Math.min(1, (T - 250) / 330)); return 'rgb(' + Math.round(120 + 135 * k) + ',' + Math.round(140 - 60 * k) + ',' + Math.round(150 - 120 * k) + ')'; }

  // 炉容器 (プール型)
  el('rect', { x: 30, y: 70, width: 300, height: 560, rx: 40, fill: '#2b3033', stroke: '#c9c6b8', 'stroke-width': 3 });
  label(40, 60, '原子炉容器 (プール型・Na 約 1,000 t)');
  var hotPool = el('rect', { x: 45, y: 110, width: 270, height: 200, fill: '#555', opacity: 0.85 });
  var coldPool = el('rect', { x: 45, y: 420, width: 270, height: 195, fill: '#555', opacity: 0.85 });
  label(55, 130, '上部プレナム (高温)'); label(55, 440, '下部プレナム (低温)');
  var core = el('rect', { x: 120, y: 320, width: 120, height: 90, fill: '#c25e1e', stroke: '#222' });
  label(132, 370, '炉心 565 体', '#fff');
  el('rect', { x: 40, y: 78, width: 280, height: 26, fill: '#6f7f8c' }); label(50, 96, 'カバーガス Ar', '#111');
  val(50, 150, '℃', function (g) { return g.tOut.toFixed(0); }); val(50, 460, '℃', function (g) { return g.tIn.toFixed(0); });
  val(140, 330, '%', function (g) { return (g.powerFrac * 100).toFixed(1); }, 80);
  val(230, 150, 'mm', function (g) { return g.naLevelMm.toFixed(0); }, 78); label(232, 144, '液位', '#ccc');
  // ГЦН-1 ×3 (炉容器内)
  var p1 = [];
  for (var i = 0; i < 3; i++) {
    var cy = 470 + i * 45;
    p1.push(el('circle', { cx: 290, cy: cy, r: 14, fill: '#69a84f', stroke: '#222' }));
    label(242, cy + 4, 'ГЦН-1-' + (i + 1), '#fff');
  }

  // 3 ループ: IHX → 2 次ホットレグ → SG → ГЦН-2 → IHX
  var loopPipes = [], p2 = [], sgBox = [], ahxBox = [], prim = [];
  for (i = 0; i < 3; i++) {
    var y0 = 100 + i * 200;
    // IHX (容器内から外へ: 図では容器右側に置く)
    el('rect', { x: 340, y: y0 + 30, width: 70, height: 110, fill: '#4d5458', stroke: '#c9c6b8', 'stroke-width': 2 });
    label(346, y0 + 26, 'IHX-' + (i + 1) + ' ×2');
    var pin = pipe('M315 200 H324 V' + (y0 + 45) + ' H340');           // 上部プレナム → IHX (1 次 Na, 実機は IHX も炉容器の中)
    var pout = pipe('M340 ' + (y0 + 125) + ' H336 V520 H315');          // IHX → 下部プレナム
    prim.push({ i: pin, o: pout });
    var hot = pipe('M410 ' + (y0 + 50) + ' H600 V' + (y0 + 40) + ' H640');
    var cold = pipe('M640 ' + (y0 + 130) + ' H560 V' + (y0 + 120) + ' H410');
    loopPipes.push({ hot: hot, cold: cold });
    p2.push(el('circle', { cx: 560, cy: y0 + 120, r: 14, fill: '#69a84f', stroke: '#222' }));
    label(530, y0 + 152, 'ГЦН-2-' + (i + 1));
    val(430, y0 + 56, '℃', (function (k) { return function (g) { return g.secHot[k].toFixed(0); }; })(i), 70);
    val(430, y0 + 98, '℃', (function (k) { return function (g) { return g.secCold[k].toFixed(0); }; })(i), 70);
    // SG (蒸発器 + 過熱器 10 セクション)
    sgBox.push(el('rect', { x: 640, y: y0 + 20, width: 110, height: 130, fill: '#4d5458', stroke: '#c9c6b8', 'stroke-width': 2 }));
    label(648, y0 + 16, 'SG-' + (i + 1) + ' (10 区分)');
    val(660, y0 + 60, 'MW', (function (k) { return function (g) { return g.qSgLoop[k].toFixed(0); }; })(i), 76);
    val(660, y0 + 90, 'H₂', (function (k) { return function (g) { return g.h2Sg[k].toFixed(2); }; })(i), 76);
    // AHX (ループ 1・2)
    if (i < 2) {
      ahxBox.push(el('rect', { x: 470, y: y0 - 10, width: 80, height: 26, fill: '#5b6063', stroke: '#c9c6b8' }));
      label(476, y0 + 8, 'AHX-' + (i + 1), '#fff'); pipe('M510 ' + (y0 + 16) + ' V' + (y0 + 50));
    }
    // 蒸気・給水
    pipe('M750 ' + (y0 + 40) + ' H820 V90', 'steam');
    pipe('M750 ' + (y0 + 130) + ' H860 V650', 'feed');
  }
  // 1 次 Na の流れ (炉心 → 上部 → IHX → 下部 → ГЦН → 炉心)
  // 主蒸気母管 → タービン, БРУ-К, 復水器, 給水ポンプ
  pipe('M820 90 H1000', 'steam');
  el('polygon', { points: '1000,60 1120,40 1120,140 1000,120', fill: '#5b6063', stroke: '#c9c6b8', 'stroke-width': 2 });
  label(1130, 30, 'タービン К-800-130');
  var gen = el('rect', { x: 1140, y: 60, width: 90, height: 60, fill: '#5b6063', stroke: '#c9c6b8', 'stroke-width': 2 }); label(1150, 95, '発電機', '#fff');
  val(1140, 130, 'MW', function (g) { return g.elecMW.toFixed(0); }, 90);
  val(840, 60, 'MPa', function (g) { return g.steamP.toFixed(2); }, 80); val(930, 60, '℃', function (g) { return g.steamT.toFixed(0); }, 60);
  val(840, 100, 'kg/s', function (g) { return g.steamFlow.toFixed(0); }, 80);
  pipe('M940 90 V260 H1000', 'steam'); label(950, 250, 'БРУ-К'); var bru = el('rect', { x: 935, y: 170, width: 12, height: 22, fill: '#69a84f' });
  val(960, 180, '%', function (g) { return (g.bypass * 100).toFixed(0); }, 50);
  pipe('M1060 140 V230');
  el('rect', { x: 1000, y: 230, width: 160, height: 80, fill: '#4d5458', stroke: '#c9c6b8', 'stroke-width': 2 }); label(1010, 250, '復水器');
  val(1060, 280, '%', function (g) { return g.vacuum.toFixed(0); }, 60); label(1010, 294, '真空', '#ccc');
  pipe('M1080 310 V650 H860', 'feed');
  var fwp = el('circle', { cx: 980, cy: 650, r: 16, fill: '#69a84f', stroke: '#222' }); label(940, 690, '給水ポンプ (210 ℃)');
  val(1000, 600, 'kg/s', function (g) { return g.feedFlow.toFixed(0); }, 80);

  var steamPaths = svg.querySelectorAll('.steam'), feedPaths = svg.querySelectorAll('.feed');
  function upd() {
    if (document.getElementById('sysTab').style.display === 'none') return;
    var sim = window.bn800Sim && window.bn800Sim(); if (!sim) return; var g = sim.getState();
    hotPool.setAttribute('fill', tcol(g.tOut)); coldPool.setAttribute('fill', tcol(g.tIn));
    core.setAttribute('fill', g.powerFrac > 0.05 ? '#c25e1e' : '#7a6a35');
    p1.forEach(function (c, i) { c.setAttribute('fill', g.pumpOn[i] ? '#d42a1e' : '#69a84f'); });
    p2.forEach(function (c, i) { c.setAttribute('fill', g.pump2On[i] ? '#d42a1e' : '#69a84f'); });
    loopPipes.forEach(function (lp, i) { lp.hot.setAttribute('stroke', tcol(g.secHot[i])); lp.cold.setAttribute('stroke', tcol(g.secCold[i])); });
    sgBox.forEach(function (b, i) { b.setAttribute('stroke', g.sgIsolated[i] ? '#e8b81c' : '#c9c6b8'); });
    ahxBox.forEach(function (b, i) { b.setAttribute('fill', g.ahx[i] ? '#9c4a3a' : '#5b6063'); });
    Array.prototype.forEach.call(steamPaths, function (p) { p.setAttribute('stroke', g.steamFlow > 5 ? '#d8d2bd' : '#6d7276'); });
    Array.prototype.forEach.call(feedPaths, function (p) { p.setAttribute('stroke', g.feedFlow > 5 ? '#6aa0d8' : '#6d7276'); });
    fwp.setAttribute('fill', g.feedOn > 0 ? '#d42a1e' : '#69a84f');
    prim.forEach(function (pp) { pp.i.setAttribute('stroke', tcol(g.tOut)); pp.o.setAttribute('stroke', tcol(g.tIn)); });
    bru.setAttribute('fill', g.bypass > 0.01 ? '#d42a1e' : '#69a84f');
    vals.forEach(function (v) { v.t.textContent = v.f(g) + ' ' + v.u; });
  }
  setInterval(upd, 250);

  // タブ切替
  Array.prototype.forEach.call(document.querySelectorAll('#tabs .tabbtn'), function (b) {
    b.onclick = function () {
      document.querySelectorAll('#tabs .tabbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
      document.getElementById('mainTab').style.display = b.dataset.view === 'main' ? '' : 'none';
      document.getElementById('sysTab').style.display = b.dataset.view === 'sys' ? '' : 'none';
      document.getElementById('nisTab').style.display = b.dataset.view === 'nis' ? '' : 'none';
      ['sg', 'tb', 'rec', 'pri', 'saf'].forEach(function (v) { document.getElementById(v + 'Tab').style.display = b.dataset.view === v ? '' : 'none'; });
      upd();
    };
  });
})();

/* ---------------- 核計装・炉心 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var lc = $('nisLog').getContext('2d'), rc = $('rhoBars').getContext('2d'), hist = [];
  var rows = [['燃料 平均 ℃', function (g) { return g.tFuel.toFixed(0); }], ['炉心出口 Na ℃', function (g) { return g.tCoreOut.toFixed(0); }],
    ['炉入口 Na ℃', function (g) { return g.tIn.toFixed(0); }], ['1 次 流量 %', function (g) { return (g.flowFrac * 100).toFixed(1); }],
    ['КС 挿入 %', function (g) { return (g.ks * 100).toFixed(1); }], ['РС 挿入 %', function (g) { return (g.rs * 100).toFixed(1); }],
    ['АЗ 挿入 %', function (g) { return (g.az * 100).toFixed(0); }], ['浮遊棒 挿入 %', function (g) { return (g.paz * 100).toFixed(0); }],
    ['カバーガス MPa', function (g) { return g.coverGasMPa.toFixed(3); }], ['Na 液位 mm', function (g) { return g.naLevelMm.toFixed(0); }]];
  var cells = rows.map(function (r) {
    var d = document.createElement('div'); d.style.cssText = 'display:grid;grid-template-columns:1fr 110px;gap:6px;align-items:center;margin-bottom:5px';
    d.innerHTML = '<span class="lbl" style="color:#141614;font-size:12px">' + r[0] + '</span><div class="dwin num"><span>0</span></div>';
    $('coreT').appendChild(d); return d.querySelector('span:last-child') || d.querySelector('.dwin span');
  });
  function drawLog(g) {
    var w = 380, h = 330; lc.fillStyle = '#ddd6bd'; lc.fillRect(0, 0, w, h);
    lc.font = '10px sans-serif'; lc.fillStyle = '#333';
    for (var d = -10; d <= 1; d++) { var y = h - (d + 10) / 11 * (h - 20) - 10; lc.strokeStyle = '#b9b29a'; lc.beginPath(); lc.moveTo(34, y); lc.lineTo(w, y); lc.stroke(); lc.fillText('1e' + d, 2, y + 3); }
    [['起動', -10, -5, '#6d7a86'], ['中間', -7, -1, '#8b957f'], ['出力', -2, 0.1, '#c9b458']].forEach(function (b, i) {
      var y1 = h - (b[2] + 10) / 11 * (h - 20) - 10, y2 = h - (b[1] + 10) / 11 * (h - 20) - 10; lc.fillStyle = b[3]; lc.fillRect(40 + i * 10, y1, 8, y2 - y1);
    });
    lc.strokeStyle = '#c22e1f'; lc.lineWidth = 2; lc.beginPath();
    hist.forEach(function (v, i) { var y = h - (Math.log10(Math.max(v, 1e-10)) + 10) / 11 * (h - 20) - 10, x = 80 + i * (w - 85) / 240; i ? lc.lineTo(x, y) : lc.moveTo(x, y); });
    lc.stroke(); lc.lineWidth = 1;
  }
  function drawRho(g) {
    var sim = window.bn800Sim(); if (sim._rod0 == null) sim._rod0 = g.rhoPcm.rod;
    var w = 380, h = 330, items = [['棒', g.rhoPcm.rod - sim._rod0], ['ドップラ', g.rhoPcm.doppler], ['Na 密度', g.rhoPcm.na], ['軸方向膨張', g.rhoPcm.axial], ['径方向膨張', g.rhoPcm.radial], ['合計', g.rhoPcm.total]];
    rc.fillStyle = '#ddd6bd'; rc.fillRect(0, 0, w, h); var x0 = w / 2 + 30, sc = 0.04;
    rc.strokeStyle = '#333'; rc.beginPath(); rc.moveTo(x0, 10); rc.lineTo(x0, h - 10); rc.stroke();
    rc.font = '12px sans-serif';
    items.forEach(function (it, i) {
      var y = 20 + i * 50, v = it[1] || 0, len = Math.max(-150, Math.min(150, v * sc * (Math.abs(v) > 3000 ? 0.3 : 1)));
      rc.fillStyle = v >= 0 ? '#c22e1f' : '#2456a8'; rc.fillRect(Math.min(x0, x0 + len), y, Math.abs(len), 22);
      rc.fillStyle = '#222'; rc.fillText(it[0], 6, y + 16); rc.fillText(v.toFixed(0), x0 + (v >= 0 ? -60 : 6), y + 40);
    });
  }
  var acc = 0;
  setInterval(function () {
    var sim = window.bn800Sim && window.bn800Sim(); if (!sim) return; var g = sim.getState();
    if (++acc % 4 === 0) { hist.push(g.powerFrac); if (hist.length > 240) hist.shift(); }
    if ($('nisTab').style.display === 'none' || !$('nSr')) return;
    $('nSr').textContent = g.powerFrac < 1e-4 ? Math.round(g.powerFrac * 1e9).toLocaleString() : '---';
    $('nIr').textContent = g.powerFrac < 0.1 && g.powerFrac > 1e-7 ? (g.powerFrac * 100).toExponential(1) : '---';
    $('nPr').textContent = g.powerFrac > 0.01 ? (g.powerFrac * 100).toFixed(1) : '---';
    $('nPer').textContent = g.period > 0 && g.period < 9999 ? g.period.toFixed(0) : '∞';
    $('nDec').textContent = ((g.decayFrac || 0) * 2100).toFixed(1); $('nTh').textContent = (g.thermalMW || g.powerFrac * 2100).toFixed(0);
    rows.forEach(function (r, i) { cells[i].textContent = r[1](g); });
    drawLog(g); drawRho(g);
  }, 250);
})();

/* ---------------- 2 次系・SG (ループごと) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.bn800Sim(); };
  var ROWS = [['IHX 出口 (2 次 高温) ℃', function (g, i) { return g.secHot[i].toFixed(0); }],
    ['SG 出口 (2 次 低温) ℃', function (g, i) { return g.secCold[i].toFixed(0); }],
    ['ГЦН-2 回転数 rpm', function (g, i) { return g.pump2Rpm[i].toFixed(0); }],
    ['IHX 伝熱 MW', function (g, i) { return g.qLoop[i].toFixed(0); }],
    ['SG 伝熱 MW', function (g, i) { return g.qSgLoop[i].toFixed(0); }],
    ['SG 水側 保有量 %', function (g, i) { return (g.sgWater[i] * 100).toFixed(0); }],
    ['水素計 (Na 中) ppm', function (g, i) { return g.h2Sg[i].toFixed(2); }]];
  var cols = [];
  for (var i = 0; i < 3; i++) (function (i) {
    var p = document.createElement('div'); p.className = 'panel';
    var h = '<div class="phead"><span class="t">ループ ' + (i + 1) + '  (IHX-' + (i + 1) + ' ×2 → SG-' + (i + 1) + ')</span><span class="tagno">3' + (i + 2) + '-21</span></div>';
    ROWS.forEach(function (r) { h += window.__b7row(r[0]); });
    h += '<div class="phead" style="margin-top:10px"><span class="t">操作</span></div>';
    h += '<div class="row" style="margin-bottom:5px"><span class="lbl" style="width:70px">ГЦН-2</span><span class="lamp" id="b7s2l' + i + '"></span><button class="grn">起動</button><button>停止</button></div>';
    h += '<div class="row" style="margin-bottom:5px"><span class="lbl" style="width:70px">SG 隔離</span><span class="lamp" id="b7sgl' + i + '"></span><button class="drk">隔離</button></div>';
    if (i < 2) h += '<div class="row"><span class="lbl" style="width:70px">AHX-' + (i + 1) + '</span><span class="lamp" id="b7ahx' + i + '"></span><button class="grn">起動</button><button>停止</button></div>';
    h += '<div class="row marow"><div class="ma" data-ma="b7s2_' + i + '"></div>' + (i < 2 ? '<div class="ma" data-ma="b7ahx' + i + '"></div>' : '') + '</div>';
    p.innerHTML = h; $('sgCols').appendChild(p);
    var b = p.querySelectorAll('button');
    b[0].onclick = function () { S().pump2Start(i); }; b[1].onclick = function () { S().pump2Stop(i); };
    b[2].onclick = function () { S().sgIsolate(i); };
    if (i < 2) { b[3].onclick = function () { S().ahxSet(i, true); }; b[4].onclick = function () { S().ahxSet(i, false); }; }
    cols.push({ v: p.querySelectorAll('.dwin span'), l: p.querySelectorAll('.lamp') });
  })(i);
  var fp = document.createElement('div'); fp.className = 'panel';
  var FW = [['主蒸気 圧力 MPa', function (g) { return g.steamP.toFixed(2); }], ['主蒸気 温度 ℃', function (g) { return g.steamT.toFixed(0); }],
    ['主蒸気 流量 kg/s', function (g) { return g.steamFlow.toFixed(0); }], ['給水 流量 kg/s', function (g) { return g.feedFlow.toFixed(0); }],
    ['給水 温度 ℃', function () { return S().feedT().toFixed(0); }], ['給水調節弁 %', function (g) { return (g.feedValve * 100).toFixed(0); }],
    ['給水ポンプ 運転台数', function (g) { return g.feedOn; }], ['БРУ-К 開度 %', function (g) { return (g.bypass * 100).toFixed(0); }]];
  var fh = '<div class="phead"><span class="t">給水・主蒸気</span><span class="tagno">37-21</span></div>';
  FW.forEach(function (r) { fh += window.__b7row(r[0]); });
  fh += '<div class="lbl" style="white-space:normal;line-height:15px;margin-top:8px">給水は炉出力に合わせて送る (出力・給水比)。2 次 Na を止めたループには給水を送らない。SG は蒸発器・過熱器を 10 区分に分けたモジュール型 (実機)。</div>';
  fp.innerHTML = fh; $('sgCols').appendChild(fp);
  var fv = fp.querySelectorAll('.dwin span');
  setInterval(function () {
    if (!$('sgTab') || $('sgTab').style.display === 'none') return;
    var g = S().getState();
    cols.forEach(function (c, i) {
      ROWS.forEach(function (r, k) { c.v[k].textContent = r[1](g, i); });
      c.l[0].className = 'lamp ' + (g.pump2On[i] ? 'r' : 'g'); c.l[1].className = 'lamp ' + (g.sgIsolated[i] ? 'y' : 'g');
      if (c.l[2]) c.l[2].className = 'lamp ' + (g.ahx[i] ? 'r' : 'g');
    });
    FW.forEach(function (r, k) { fv[k].textContent = r[1](g); });
  }, 250);
})();

/* ---------------- タービン・復水器 / 記録・保守 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.bn800Sim(); };
  function panel(title, tag, rows, ops, note) {
    var p = document.createElement('div'); p.className = 'panel';
    var h = '<div class="phead"><span class="t">' + title + '</span><span class="tagno">' + tag + '</span></div>';
    rows.forEach(function (r) { h += window.__b7row(r[0]); });
    if (ops) h += '<div class="phead" style="margin-top:8px"><span class="t">操作</span></div>' + ops;
    if (note) h += '<div class="lbl" style="white-space:normal;line-height:15px;margin-top:8px">' + note + '</div>';
    p.innerHTML = h; $('tbCols').appendChild(p);
    return { rows: rows, v: p.querySelectorAll('.dwin span'), el: p };
  }
  var P = [];
  P.push(panel('タービン К-800-130', '51-21', [['回転数 rpm', function (g) { return g.rpm.toFixed(0); }], ['蒸気加減弁 %', function (g) { return (g.tv * 100).toFixed(1); }],
    ['主蒸気 圧力 MPa', function (g) { return g.steamP.toFixed(2); }], ['主蒸気 温度 ℃', function (g) { return g.steamT.toFixed(0); }],
    ['入口 蒸気流量 kg/s', function (g) { return (g.steamFlow * (1 - g.bypass * 0)).toFixed(0); }], ['状態', function (g) { return g.tgTripped ? 'トリップ' : '運転'; }]],
    '<div class="row" style="margin-bottom:5px"><button data-a="tgReset" class="grn">TG 復帰</button><button data-a="tgTrip" class="drk">TG トリップ</button></div><div class="row marow"><div class="ma" data-ma="b7tv"></div></div>',
    '復帰には真空 80% 以上が要る。遮断器は 3,000 ±15 rpm で投入できる。'));
  P.push(panel('発電機・送電', '54-21', [['電気出力 MW', function (g) { return g.elecMW.toFixed(0); }], ['負荷設定 MW', function () { return S().loadSet.toFixed(0); }],
    ['遮断器', function (g) { return g.brk ? '入' : '切'; }], ['周波数 Hz', function (g) { return (g.rpm / 60).toFixed(2); }]],
    '<div class="row" style="margin-bottom:5px"><button data-a="cbOn" class="grn">遮断器 入</button><button data-a="cbOff">切</button></div><div class="row marow"><div class="ma" data-ma="b7ld"></div></div>',
    '負荷設定は調速で追う。主蒸気圧が 11 MPa を切ると加減弁を絞って圧力を守る。'));
  P.push(panel('復水器・БРУ-К', '42-21', [['真空 %', function (g) { return g.vacuum.toFixed(0); }], ['БРУ-К 開度 %', function (g) { return (g.bypass * 100).toFixed(0); }],
    ['循環水', function () { return S().cwOn ? '運転' : '停止'; }], ['給水ポンプ 台数', function (g) { return g.feedOn; }]],
    '<div class="row" style="margin-bottom:5px"><span class="lbl">循環水</span><button data-a="cwOn" class="grn">入</button><button data-a="cwOff">切</button></div><div class="row" style="margin-bottom:5px"><span class="lbl">БРУ-К</span><button data-a="byAuto">自動</button><button data-a="byMan">手動</button></div><div class="row"><span class="lbl">給水ポンプ</span><button data-a="fpUp">起動</button><button data-a="fpDn">停止</button></div>',
    'БРУ-К (復水器へのタービンバイパス) は定格蒸気の 60% (推定)。運転中 14.2 MPa、遮断器開放時 13.0 MPa で開く。'));
  var ACT = {
    tgReset: function (s) { s.tgReset(); }, tgTrip: function (s) { s.tgTrip('手動'); },
    tvDn5: function (s) { s.setTV(s.tvTarget - 0.05); }, tvDn: function (s) { s.setTV(s.tvTarget - 0.01); }, tvUp: function (s) { s.setTV(s.tvTarget + 0.01); }, tvUp5: function (s) { s.setTV(s.tvTarget + 0.05); },
    cbOn: function (s) { s.breaker(true); }, cbOff: function (s) { s.breaker(false); },
    ldDn50: function (s) { s.setLoad(s.loadSet - 50); }, ldDn: function (s) { s.setLoad(s.loadSet - 10); }, ldUp: function (s) { s.setLoad(s.loadSet + 10); }, ldUp50: function (s) { s.setLoad(s.loadSet + 50); },
    cwOn: function (s) { s.setCW(true); }, cwOff: function (s) { s.setCW(false); }, byAuto: function (s) { s.setBypassAuto(true); }, byMan: function (s) { s.setBypassAuto(false); },
    fpDn: function (s) { s.feedPumps(s.feedOn - 1); }, fpUp: function (s) { s.feedPumps(s.feedOn + 1); }
  };
  $('tbCols').addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](S()); });

  // 記録・保守
  var PENS = [['中性子出力 %', '#c22e1f', 0, 120, function (g) { return g.powerFrac * 100; }], ['炉出口 Na ℃', '#2456a8', 300, 650, function (g) { return g.tOut; }],
    ['炉入口 Na ℃', '#5c8fd6', 300, 650, function (g) { return g.tIn; }], ['主蒸気圧 MPa', '#2e7d32', 0, 18, function (g) { return g.steamP; }],
    ['電気出力 MW', '#7b4fa0', 0, 1000, function (g) { return g.elecMW; }], ['燃料 平均 ℃', '#b8860b', 0, 2500, function (g) { return g.tFuel; }]];
  $('recLeg').innerHTML = PENS.map(function (p) { return '<span style="color:' + p[1] + ';font-weight:700">■ ' + p[0] + ' (' + p[2] + '–' + p[3] + ')</span>'; }).join('');
  var hist = [], cvs = $('recBig'), cx = cvs.getContext('2d'), lastT = -1;
  function drawBig() {
    var w = cvs.width, h = cvs.height; cx.fillStyle = '#ddd6bd'; cx.fillRect(0, 0, w, h); cx.strokeStyle = '#b9b29a';
    for (var k = 1; k < 10; k++) { cx.beginPath(); cx.moveTo(0, h * k / 10); cx.lineTo(w, h * k / 10); cx.stroke(); }
    for (k = 1; k < 12; k++) { cx.beginPath(); cx.moveTo(w * k / 12, 0); cx.lineTo(w * k / 12, h); cx.stroke(); }
    PENS.forEach(function (p, j) {
      cx.strokeStyle = p[1]; cx.lineWidth = 1.6; cx.beginPath();
      hist.forEach(function (r, i) { var x = w - (hist.length - 1 - i) * (w / 360), y = h - Math.max(0, Math.min(1, (r[j] - p[2]) / (p[3] - p[2]))) * h; i ? cx.lineTo(x, y) : cx.moveTo(x, y); });
      cx.stroke();
    });
    cx.lineWidth = 1;
  }
  // 保存・読込 (3 枠, localStorage)
  var KEY = 'pps_bn800_slot_';
  var sl = $('slots');
  for (var n = 1; n <= 3; n++) (function (n) {
    var r = document.createElement('div'); r.className = 'row'; r.style.marginBottom = '5px';
    r.innerHTML = '<span class="lbl" style="width:40px">枠 ' + n + '</span><button class="grn">保存</button><button>読込</button><span class="lbl" style="flex:1;font-weight:400"></span>';
    var b = r.querySelectorAll('button'), info = r.querySelectorAll('.lbl')[1];
    function show() { try { var d = JSON.parse(localStorage.getItem(KEY + n) || 'null'); info.textContent = d ? d.label : '空'; } catch (e) { info.textContent = '空'; } }
    b[0].onclick = function () {
      var s = S(), o = {}; Object.keys(s).forEach(function (k) { var v = s[k]; if (typeof v !== 'function' && k !== 'ic') o[k] = v; });
      var g = s.getState(); localStorage.setItem(KEY + n, JSON.stringify({ label: new Date().toLocaleString('ja-JP') + ' 出力 ' + (g.powerFrac * 100).toFixed(1) + '%', ic: s.ic.id, st: o })); show();
    };
    b[1].onclick = function () {
      var d = JSON.parse(localStorage.getItem(KEY + n) || 'null'); if (!d) return;
      var s = S(); Object.keys(d.st).forEach(function (k) { s[k] = d.st[k]; });
    };
    sl.appendChild(r); show();
  })(n);

  setInterval(function () {
    var s = S(), g = s.getState();
    if (Math.floor(g.t / 10) !== lastT) { lastT = Math.floor(g.t / 10); hist.push(PENS.map(function (p) { return p[4](g); })); if (hist.length > 360) hist.shift(); }
    if ($('tbTab').style.display !== 'none') P.forEach(function (p) { p.rows.forEach(function (r, k) { p.v[k].textContent = r[1](g); }); });
    if ($('recTab').style.display !== 'none' && $('evlogBig')) {
      drawBig();
      $('evlogBig').innerHTML = g.events.slice().reverse().map(function (ev) { var t = Math.floor(ev.t || 0); return ('0' + (t / 3600 | 0)).slice(-2) + ':' + ('0' + ((t / 60 | 0) % 60)).slice(-2) + ':' + ('0' + t % 60).slice(-2) + ' ' + ev.msg; }).join('<br>');
    }
  }, 250);
})();

/* ---------------- 1 次系・IHX / 安全系・保護 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.bn800Sim(); };
  function rowsHtml(rows) { return rows.map(function (r) { return window.__b7row(r[0]); }).join(''); }
  var pri = [];
  for (var i = 0; i < 3; i++) (function (i) {
    var rows = [['回転数 rpm', function (g) { return g.pumpRpm[i].toFixed(0); }], ['IHX-' + (i + 1) + ' 伝熱 MW', function (g) { return g.qLoop[i].toFixed(0); }],
      ['2 次 入口 ℃', function (g) { return g.secCold[i].toFixed(0); }], ['2 次 出口 ℃', function (g) { return g.secHot[i].toFixed(0); }]];
    var p = document.createElement('div'); p.className = 'panel';
    p.innerHTML = '<div class="phead"><span class="t">ГЦН-1-' + (i + 1) + ' / IHX-' + (i + 1) + '</span><span class="tagno">31-2' + (i + 1) + '</span></div>' + rowsHtml(rows) +
      '<div class="phead" style="margin-top:8px"><span class="t">操作</span></div><div class="row" style="margin-bottom:5px"><span class="lamp" id="b7p1l' + i + '"></span><button class="grn">起動</button><button>停止</button></div><div class="row"><span class="lbl">ポニーモータ</span><span class="lamp" id="b7pon' + i + '"></span><button class="grn">入</button><button>切</button></div><div class="row marow"><div class="ma" data-ma="b7s1_' + i + '"></div></div>';
    $('priCols').appendChild(p);
    var b = p.querySelectorAll('button');
    b[0].onclick = function () { S().pumpStart(i); }; b[1].onclick = function () { S().pumpStop(i); };
    b[2].onclick = function () { S().pony(i, true); }; b[3].onclick = function () { S().pony(i, false); };
    pri.push({ rows: rows, v: p.querySelectorAll('.dwin span'), l: p.querySelectorAll('.lamp'), i: i });
  })(i);
  var poolRows = [['炉出口 (上部プレナム) ℃', function (g) { return g.tOut.toFixed(0); }], ['炉心出口 ℃', function (g) { return g.tCoreOut.toFixed(0); }],
    ['炉入口 (下部プレナム) ℃', function (g) { return g.tIn.toFixed(0); }], ['1 次 流量 %', function (g) { return (g.flowFrac * 100).toFixed(1); }],
    ['Na 液位 mm', function (g) { return g.naLevelMm.toFixed(0); }], ['カバーガス MPa', function (g) { return g.coverGasMPa.toFixed(3); }]];
  var pp = document.createElement('div'); pp.className = 'panel';
  pp.innerHTML = '<div class="phead"><span class="t">炉容器 (プール)</span><span class="tagno">21-21</span></div>' + rowsHtml(poolRows) +
    '<div class="lbl" style="white-space:normal;line-height:15px;margin-top:8px">ГЦН-1 は 3 台・炉容器内の低温側。IHX は 6 基 (1 ループ 2 基)。全台停止でも炉容器内の自然循環で数 % の流量が残る (推定)。</div>';
  $('priCols').appendChild(pp); var pv = pp.querySelectorAll('.dwin span');

  var PROT = [['出力 高高', '110 %', function (g) { return (g.powerFrac * 100).toFixed(1) + ' %'; }, function (g) { return g.powerFrac > 1.07; }],
    ['周期 短', '10 s', function (g) { return g.period > 0 && g.period < 9999 ? g.period.toFixed(0) + ' s' : '∞'; }, function (g) { return g.period > 0 && g.period < 20; }],
    ['炉出口 Na 高高', '575 ℃', function (g) { return g.tOut.toFixed(0) + ' ℃'; }, function (g) { return g.tOut > 560; }],
    ['出力/流量 比 高', '流量 < 出力の 60%', function (g) { return (g.flowFrac * 100).toFixed(0) + ' %'; }, function (g) { return g.powerFrac > 0.05 && g.flowFrac < 0.7 * Math.max(g.powerFrac, 0.4); }],
    ['ГЦН-1 2 台停止 (50% 以上)', '運転 < 2 台', function (g) { return g.pumpOn.filter(Boolean).length + ' 台'; }, function (g) { return g.pumpOn.filter(Boolean).length < 3; }],
    ['炉容器 Na 液位 低低 (漏えい)', '−300 mm', function (g) { return g.naLevelMm.toFixed(0) + ' mm'; }, function (g) { return !!g.alarms.NA_LVL_LO; }],
    ['SG 水素 高高 (水漏えい)', '1.5 ppm', function (g) { return Math.max.apply(null, g.h2Sg).toFixed(2) + ' ppm'; }, function (g) { return !!g.alarms.SG_H2; }],
    ['水力浮遊棒 (受動)', '1 次 流量 < 50%', function (g) { return (g.paz * 100).toFixed(0) + ' % 挿入'; }, function (g) { return g.paz > 0.05; }]];
  $('protTbl').innerHTML = '<div style="display:grid;grid-template-columns:1fr 130px 120px 20px;gap:4px 8px;align-items:center">' +
    '<span class="lbl">信号</span><span class="lbl">設定値</span><span class="lbl">現在値</span><span></span>' +
    PROT.map(function (p) { return '<span class="lbl" style="font-size:12px">' + p[0] + '</span><span class="lbl" style="font-weight:400">' + p[1] + '</span><div class="dwin num"><span>0</span></div><span class="lamp"></span>'; }).join('') + '</div>';
  var protV = $('protTbl').querySelectorAll('.dwin span'), protL = $('protTbl').querySelectorAll('.lamp');
  var safRows = [['АЗ', function (g) { return g.azActive ? '作動' : '待機'; }], ['АЗ 棒 挿入 %', function (g) { return (g.az * 100).toFixed(0); }],
    ['崩壊熱 MW', function (g) { return ((g.decayFrac || 0) * 2100).toFixed(1); }], ['AHX-1 ダンパ %', function (g) { return (g.ahxDamper[0] * 100).toFixed(0); }],
    ['AHX-2 ダンパ %', function (g) { return (g.ahxDamper[1] * 100).toFixed(0); }]];
  $('safOps').innerHTML = rowsHtml(safRows) + '<div class="phead" style="margin-top:8px"><span class="t">操作</span></div>' +
    '<div class="row" style="margin-bottom:5px"><span class="lbl" style="width:60px">AHX-1</span><span class="lamp"></span><button class="grn" data-x="a1on">起動</button><button data-x="a1off">停止</button><button data-x="a1d0">ダンパ 0</button><button data-x="a1d1">全開</button></div>' +
    '<div class="row" style="margin-bottom:5px"><span class="lbl" style="width:60px">AHX-2</span><span class="lamp"></span><button class="grn" data-x="a2on">起動</button><button data-x="a2off">停止</button><button data-x="a2d0">ダンパ 0</button><button data-x="a2d1">全開</button></div>' +
    '<div class="row"><span class="lbl" style="width:60px">АЗ</span><button data-x="azr">АЗ 復帰</button></div>' +
    '<div class="lbl" style="white-space:normal;line-height:15px;margin-top:8px">AHX は 2 次系 ループ 1・2 の空気冷却器 (1 系統 約 8 MW, 推定)。АЗ 復帰は АЗ 棒 全挿入・КС 全挿入・1 次 流量 20% 以上で行える。</div>';
  var XA = { a1on: function (s) { s.ahxSet(0, true); }, a1off: function (s) { s.ahxSet(0, false); }, a1d0: function (s) { s.ahxDamperSet(0, 0); }, a1d1: function (s) { s.ahxDamperSet(0, 1); },
    a2on: function (s) { s.ahxSet(1, true); }, a2off: function (s) { s.ahxSet(1, false); }, a2d0: function (s) { s.ahxDamperSet(1, 0); }, a2d1: function (s) { s.ahxDamperSet(1, 1); }, azr: function (s) { s.azReset(); } };
  $('safOps').addEventListener('click', function (e) { var b = e.target.closest('button[data-x]'); if (b) XA[b.dataset.x](S()); });
  var safV = $('safOps').querySelectorAll('.dwin span'), safL = $('safOps').querySelectorAll('.lamp');

  setInterval(function () {
    var s = S(), g = s.getState();
    if ($('priTab').style.display !== 'none') {
      pri.forEach(function (p) { p.rows.forEach(function (r, k) { p.v[k].textContent = r[1](g); }); p.l[0].className = 'lamp ' + (g.pumpOn[p.i] ? 'r' : 'g'); p.l[1].className = 'lamp ' + (s.ponyOn[p.i] ? 'r' : 'g'); });
      poolRows.forEach(function (r, k) { pv[k].textContent = r[1](g); });
    }
    if ($('safTab').style.display !== 'none') {
      PROT.forEach(function (p, k) { protV[k].textContent = p[2](g); protL[k].className = 'lamp ' + (p[3](g) ? 'y' : 'g'); });
      safRows.forEach(function (r, k) { safV[k].textContent = r[1](g); });
      safL[0].className = 'lamp ' + (g.ahx[0] ? 'r' : 'g'); safL[1].className = 'lamp ' + (g.ahx[1] ? 'r' : 'g');
    }
  }, 250);
})();
(function () { var q = new URLSearchParams(location.search).get('ic'); if (!q) return; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x.dataset.ic === q); }); })();

(function () {
  if (!window.PPSMA) return;
  PPSMA.sim(function () { return window.__b7sim && window.__b7sim(); });
  PPSMA.opt({ dig: 'dwin num' });
  PPSMA.add({ id: 'b7fw', name: '給水調節弁', tag: '37-11', auto: true, stroke: 20, ramp: 40,
    get: function (s) { return s.feedValve; }, set: function (s, v) { s.feedValve = Math.max(0, Math.min(1, v)); },
    isAuto: function (s) { return s.feedAuto; }, setAuto: function (s, on) { s.feedAuto = !!on; } });
  PPSMA.add({ id: 'b7tv', name: '蒸気加減弁', tag: '51-11', stroke: 10, ramp: 60,
    get: function (s) { return s.tvTarget; }, set: function (s, v) { s.setTV(v); }, blocked: function (s) { return s.tgTripped || s.brk; } });   // 並列中は負荷設定 (出力調節) が弁を動かす。手動の指令が残って弁を引き戻さないようにする
  PPSMA.add({ id: 'b7ld', kind: 'sp', name: '負荷設定', tag: '51-21', lo: 0, hi: 900, labels: [0, 450, 900], unit: 'MW', dec: 0, cells: 4,
    sp: function (s) { return s.loadSet; }, pv: function (s) { return s.getState().elecMW; },
    dn: function (s) { s.setLoad(s.loadSet - 10); }, up: function (s) { s.setLoad(s.loadSet + 10); } });
  [0, 1, 2].forEach(function (i) {
    PPSMA.add({ id: 'b7s1_' + i, kind: 'sp', name: 'ГЦН-1-' + (i + 1) + ' 回転数', tag: '31-3' + (i + 1), lo: 0, hi: 1000, labels: [0, 500, 1000], unit: 'rpm', dec: 0, cells: 4,
      sp: function (s) { return s.pumpRpmSet[i]; }, pv: function (s) { return s.pumpRpm[i]; },
      dn: function (s) { s.pumpSpeed(i, s.pumpRpmSet[i] - 50); }, up: function (s) { s.pumpSpeed(i, s.pumpRpmSet[i] + 50); } });
    PPSMA.add({ id: 'b7s2_' + i, kind: 'sp', name: 'ГЦН-2-' + (i + 1) + ' 回転数', tag: '32-3' + (i + 1), lo: 0, hi: 1000, labels: [0, 500, 1000], unit: 'rpm', dec: 0, cells: 4,
      sp: function (s) { return s.pump2RpmSet ? s.pump2RpmSet[i] : s.pump2Rpm[i]; }, pv: function (s) { return s.pump2Rpm[i]; },
      dn: function (s) { s.pump2Speed(i, s.pump2RpmSet[i] - 50); }, up: function (s) { s.pump2Speed(i, s.pump2RpmSet[i] + 50); } });
  });
  [0, 1].forEach(function (i) {
    PPSMA.add({ id: 'b7ahx' + i, name: 'AHX-' + (i + 1) + ' ダンパ', tag: '62-0' + (i + 2), stroke: 30, ramp: 60,
      get: function (s) { return s.ahxDamper[i]; }, set: function (s, v) { s.ahxDamperSet(i, v); } });
  });
})();

window.__b7tabRec('priTab', '31-41', [['炉出口 Na ℃', '#c22e1f', 300, 650, function (g) { return g.tOut; }], ['炉入口 Na ℃', '#2456a8', 300, 650, function (g) { return g.tIn; }],
  ['1 次 流量 %', '#2e7d32', 0, 120, function (g) { return g.flowFrac * 100; }], ['Na 液位 mm (±500)', '#7b4fa0', -500, 500, function (g) { return g.naLevelMm; }]]);
window.__b7tabRec('sgTab', '32-41', [['IHX 出口 (2 次) ℃', '#c22e1f', 300, 650, function (g) { return Math.max.apply(null, g.secHot); }], ['主蒸気 圧力 MPa', '#2e7d32', 0, 18, function (g) { return g.steamP; }],
  ['給水 流量 kg/s', '#2456a8', 0, 1000, function (g) { return g.feedFlow; }], ['主蒸気 流量 kg/s', '#b8860b', 0, 1000, function (g) { return g.steamFlow; }]]);
window.__b7tabRec('tbTab', '51-41', [['回転数 rpm', '#c22e1f', 0, 3600, function (g) { return g.rpm; }], ['電気出力 MW', '#7b4fa0', 0, 1000, function (g) { return g.elecMW; }],
  ['主蒸気 圧力 MPa', '#2e7d32', 0, 18, function (g) { return g.steamP; }], ['真空 %', '#2456a8', 0, 100, function (g) { return g.vacuum; }]]);
