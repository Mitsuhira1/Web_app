/* 10号機 GTHTR300 高温ガス炉 — 操作画面 (8 タブ) */
(function () {
  var E = window.PowerPlantSimGTHTR;
  var DUM = document.createElement('div'); DUM.appendChild(document.createTextNode(''));
  var $ = function (id) { return document.getElementById(id) || DUM; };
  function fmt(v, d) { return (isFinite(v) ? v : 0).toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function hms(t) { t = Math.floor(t || 0); return [t / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':'); }
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return q && /^(rated|hotStandby|hotZero|cold)$/.test(q) ? q : 'rated'; })(), sim = E.createSimulator(icId), rate = 1, hist = [], simT = 0;
  window.gthtrSim = function () { return sim; };
  window.gthtrFmt = fmt; window.gthtrHms = hms;

  // ---------------- 指示 (帯指示計)
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 105, 1],
    ['21-11', '炉入口 温度', '℃', 100, 700, function (g) { return g.tCoreIn; }, null, 0],
    ['21-12', '炉出口 温度', '℃', 100, 950, function (g) { return g.tCoreOut; }, 870, 0],
    ['21-13', '燃料 温度', '℃', 100, 1500, function (g) { return g.tFuel; }, 1250, 0],
    ['22-11', 'He 圧力', 'MPa', 0, 8, function (g) { return g.p; }, 7.3, 2],
    ['22-12', 'He 流量', 'kg/s', 0, 500, function (g) { return g.flow; }, null, 0],
    ['24-11', '圧縮機 入口', '℃', 0, 60, function (g) { return g.tCompIn; }, 40, 1],
    ['51-11', '電気出力', 'MW', 0, 300, function (g) { return g.elecMW; }, null, 0]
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
    ['N_HI', '出力 高'], ['PERIOD', '周期 短'], ['T_OUT_HI', '炉出口 高'], ['T_OUT_LO', '炉出口 低'],
    ['FUEL_HI', '燃料温度 高'], ['GRAPH_HI', '黒鉛温度 高'], ['P_HI', 'He 圧力 高'], ['P_LO', 'He 圧力 低'],
    ['FLOW_LO', 'He 流量 低'], ['COMP_IN_HI', '圧縮機入口 高'], ['REC_HI', '再生器入口 高'], ['OVSP', '過速度'],
    ['BYPASS', 'バイパス弁 開'], ['INV_MOVE', '在庫量 調整中'], ['TANK_LO', '貯蔵タンク 低'], ['ROD_BLOCK', '引抜阻止'],
    ['SCS', '停止時冷却 運転'], ['RSS', '後備停止 作動'], ['TG_TRIP', 'GT トリップ'], ['SCRAM', 'スクラム']
  ];
  var HEAVY = { SCRAM: 1, RSS: 1, N_HI: 1, PERIOD: 1, FUEL_HI: 1, T_OUT_HI: 1, P_LO: 1, OVSP: 1 };
  var almEls = {}, acked = {}, testUntil = 0;
  ALARMS.forEach(function (a) { var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d; });
  $('almAck').onclick = function () { var g = sim.getState(); for (var k in almEls) if (g.alarms[k]) acked[k] = 1; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- 操作
  var ACT = {
    riIn: function (s) { s.rodMove(0, 1); }, riOut: function (s) { s.rodMove(0, -1); }, riStop: function (s) { s.rodMove(0, 0); },
    roIn: function (s) { s.rodMove(1, 1); }, roOut: function (s) { s.rodMove(1, -1); }, roStop: function (s) { s.rodMove(1, 0); },
    rAuto: function (s) { s.setRodAuto(!s.rodAuto); }, rOn: function (s) { s.setRodAuto(true); }, rOff: function (s) { s.setRodAuto(false); },
    ivOn: function (s) { s.setInvAuto(true); }, ivOff: function (s) { s.setInv(s.invTarget); }, byOn: function (s) { s.setBypassAuto(true); }, byOff: function (s) { s.setBypass(s.bypass); },
    toDn: function (s) { s.setTOutSet(s.tOutSet - 10); }, toUp: function (s) { s.setTOutSet(s.tOutSet + 10); },
    ivA: function (s) { s.setInvAuto(!s.invAuto); }, ivDn: function (s) { s.setInv(s.invTarget - 0.05); }, ivUp: function (s) { s.setInv(s.invTarget + 0.05); },
    byA: function (s) { s.setBypassAuto(!s.bypassAuto); }, byDn: function (s) { s.setBypass(s.bypass - 0.05); }, byUp: function (s) { s.setBypass(s.bypass + 0.05); },
    fnDn: function (s) { s.setFans(s.precoolFans - 1); }, fnUp: function (s) { s.setFans(s.precoolFans + 1); },
    scsOn: function (s) { s.setScs(true); }, scsOff: function (s) { s.setScs(false); },
    tgReset: function (s) { s.tgReset(); }, tgTrip: function (s) { s.tgTrip('手動'); },
    sfcOn: function (s) { s.setSfc(true); }, sfcOff: function (s) { s.setSfc(false); },
    cbOn: function (s) { s.breaker(true); }, cbOff: function (s) { s.breaker(false); },
    ldDn: function (s) { s.setLoad(s.loadSet - 10); }, ldUp: function (s) { s.setLoad(s.loadSet + 10); },
    lr: function (s, b) { s.setLoadRate(+b.dataset.v); document.querySelectorAll('[data-a="lr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    scRst: function (s) { s.resetScram(); }, rss: function (s) { s.rssTrip('手動'); }
  };
  window.gthtrAct = ACT;
  document.addEventListener('click', function (ev) { var b = ev.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](sim, b); });
  $('azCover').onclick = function () { $('azCover').classList.add('open'); $('azBtn').hidden = false; setTimeout(function () { $('azCover').classList.remove('open'); $('azBtn').hidden = true; }, 8000); };
  $('azBtn').onclick = function () { sim.scramTrip('手動'); };

  // ---------------- 設定・模擬速度・タブ
  $('setBtn').onclick = function () { $('setPop').hidden = !$('setPop').hidden; };
  Array.prototype.forEach.call(document.querySelectorAll('.icbtn'), function (b) {
    b.onclick = function () { icId = b.dataset.ic; sim = E.createSimulator(icId); hist = []; simT = 0; acked = {}; window.gthtrReset && window.gthtrReset(); document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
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

  // ---------------- 炉心図 (六角ブロック: 燃料 90 カラムの環状炉心, 内側・外側は黒鉛反射体)
  var cm = $('coreMap'), cx = cm.getContext('2d'), cols = [];
  (function () {
    for (var q = -7; q <= 7; q++) for (var r = -7; r <= 7; r++) { var s = -q - r; if (Math.abs(s) > 7) continue; var x = q + r / 2, y = r * 0.866, d = Math.sqrt(x * x + y * y); cols.push({ x: x, y: y, d: d }); }
    cols.sort(function (a, b) { return a.d - b.d; });
    cols.forEach(function (c, k) { c.kind = k < 37 ? 'inR' : (k < 127 ? 'fuel' : 'outR'); });   // 内側反射体 37・燃料 90・外側反射体 (配置は推定)
    var ri = 0; cols.forEach(function (c) { if (c.kind === 'inR' && c.d > 1.5 && c.d < 3.6) c.rod = 'in'; if (c.kind === 'outR' && (ri++ % 3 === 0)) c.rod = 'out'; });
  })();
  function drawCore(g) {
    var w = cm.width, h = cm.height; cx.fillStyle = '#565b54'; cx.fillRect(0, 0, w, h);
    var sc = 11.5, R = sc * 0.56;
    cols.forEach(function (c) {
      var col = '#6d7270';
      if (c.kind === 'fuel') { var p = (1.1 - 0.25 * Math.abs(c.d - 5) / 1.5) * g.powerFrac; col = p > 0.95 ? '#c25e1e' : p > 0.75 ? '#cf8433' : p > 0.4 ? '#c9b458' : p > 0.05 ? '#8b957f' : '#6d7a86'; }
      var X = w / 2 + c.x * sc, Y = h / 2 + c.y * sc;
      cx.fillStyle = col; cx.beginPath(); for (var k = 0; k < 6; k++) { var an = Math.PI / 6 + k * Math.PI / 3; cx.lineTo(X + R * Math.cos(an), Y + R * Math.sin(an)); } cx.closePath(); cx.fill();
      if (c.rod) { var ins = c.rod === 'in' ? g.rodIn : g.rodOut; if (ins > 0.02) { cx.fillStyle = c.rod === 'in' ? '#2e6fb8' : '#1b1d1b'; cx.beginPath(); cx.arc(X, Y, 1.5 + 2.5 * ins, 0, 6.3); cx.fill(); } }
    });
  }
  var rc = $('rec'), rx = rc.getContext('2d');
  function drawRec() {
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 100) / 850; }], ['#2e7d32', function (p) { return p.e / 300; }]].forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke();
    });
  }

  function render() {
    var g = sim.getState();
    $('hMWe').textContent = fmt(g.elecMW); $('hMWt').textContent = fmt(g.thermalMW); $('hTo').textContent = fmt(g.tCoreOut); $('hClock').textContent = hms(simT);
    $('tabStat').textContent = 'He ' + fmt(g.tCoreIn) + '/' + fmt(g.tCoreOut) + ' ℃ ' + fmt(g.p, 2) + ' MPa  在庫 ' + fmt(g.inv * 100) + '%  ' + fmt(g.rpm) + ' rpm';
    $('wPow').textContent = fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 5 : 1);
    $('wPer').textContent = Math.abs(g.period) > 9999 ? '∞' : fmt(g.period, 0);
    $('wRho').textContent = fmt(g.rhoPcm.total, 1); $('wTg').textContent = fmt(g.tGraph);
    $('barIn').style.width = (g.rodIn * 100) + '%'; $('barOut').style.width = (g.rodOut * 100) + '%';
    $('barRss').style.width = (g.rss * 100) + '%'; $('barXe').style.width = Math.min(100, g.xeRel / 2.5 * 100) + '%';
    STRIPS.forEach(function (s, i) { var v = s[5](g); stripEls[i].ptr.style.left = Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)) + '%'; stripEls[i].val.textContent = fmt(v, s[7]); });
    var test = Date.now() < testUntil, blink = (Date.now() / 500 | 0) % 2;
    for (var k in almEls) { var on = test || g.alarms[k]; if (!g.alarms[k]) delete acked[k]; var e = almEls[k]; e.className = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') : ''); if (on && !acked[k] && !test && blink) e.className = 'atile'; }
    $('bRAuto').classList.toggle('on', g.rodAuto); $('blkLamp').className = 'lamp ' + (g.rodBlock ? 'y' : '');
    $('wToSet').textContent = fmt(g.tOutSet);
    $('bIvA').classList.toggle('on', g.invAuto); $('wInv').textContent = fmt(g.invTarget * 100);
    $('bByA').classList.toggle('on', g.bypassAuto); $('wBy').textContent = fmt(g.bypass * 100);
    ['bRMan','bIvM','bByM'].forEach(function (id, k) { $(id).classList.toggle('on', ![g.rodAuto, g.invAuto, g.bypassAuto][k]); });
    $('sfcOn').classList.toggle('on', g.sfc); $('sfcOff').classList.toggle('on', !g.sfc); $('cbOn').classList.toggle('on', g.brk); $('cbOff').classList.toggle('on', !g.brk);
    $('scsOn').classList.toggle('on', g.scs); $('scsOff').classList.toggle('on', !g.scs);
    $('wFan').textContent = g.precoolFans; $('scsLamp').className = 'lamp ' + (g.scs ? 'r' : 'g');
    $('tgLamp').className = 'lamp ' + (g.tgTripped ? 'g' : 'r'); $('sfcLamp').className = 'lamp ' + (g.sfc ? 'r' : 'g'); $('cbLamp').className = 'lamp ' + (g.brk ? 'r' : 'g');
    $('wRpm').textContent = fmt(g.rpm) + ' rpm'; $('wLd').textContent = fmt(g.loadSet);
    $('wP').firstChild.nodeValue = fmt(g.p, 2); $('wW').firstChild.nodeValue = fmt(g.flow); $('wTank').firstChild.nodeValue = fmt(g.tank / 1.5 * 100);
    $('wVcs').firstChild.nodeValue = fmt(0.6 * Math.max(0, Math.min(2, (g.tGraph - 40) / 700)), 2);
    $('evlog').innerHTML = g.events.slice(-5).reverse().map(function (ev) { return hms(ev.t) + ' ' + ev.msg; }).join('<br>');
    if ($('mainTab').style.display !== 'none') { drawCore(g); drawRec(); }
  }
  var acc = 0, last = performance.now();
  function loop(now) {
    var dt = Math.min(0.5, (now - last) / 1000); last = now;
    if (rate > 0) { sim.step(dt, rate); simT += dt * rate; acc += dt * rate; if (acc >= 2) { acc = 0; var g = sim.getState(); hist.push({ n: g.powerFrac * 100, t: g.tCoreOut, e: g.elecMW }); if (hist.length > 300) hist.shift(); } }
    render(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

/* ---------------- 他の画面 */
(function () {
  var $ = function (id) { return document.getElementById(id); }, S = function () { return window.gthtrSim(); }, fmt = window.gthtrFmt, hms = window.gthtrHms;
  window.gthtrReset = function () {};
  // 系統盤
  var svg = $('sysSvg'), V = {};
  function el(t, a, txt) { var e = document.createElementNS('http://www.w3.org/2000/svg', t); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; }
  function box(x, y, w, h, name, fill) { el('rect', { x: x, y: y, width: w, height: h, fill: fill || '#5b6063', stroke: '#c8c4b0', 'stroke-width': 2 }); el('text', { x: x + w / 2, y: y + 18, 'text-anchor': 'middle' }, name); }
  function pipe(pts, col) { el('polyline', { points: pts, fill: 'none', stroke: col, 'stroke-width': 5 }); }
  function val(id, x, y) { V[id] = el('text', { x: x, y: y, class: 'pv', 'text-anchor': 'middle' }, '0'); }
  pipe('260,170 420,170', '#d0503c'); pipe('560,250 560,330', '#c87a3c'); pipe('640,430 780,430 780,500', '#b89a3c'); pipe('700,560 380,560', '#5a8ac0');
  pipe('300,500 300,450 460,450', '#7aa0d0'); pipe('460,360 180,360 180,300', '#a0b8d8');
  pipe('400,450 400,312 880,312 880,330', '#888'); pipe('880,400 880,480 840,480 840,500', '#888');
  box(100, 100, 160, 200, '原子炉 (600 MWt)', '#6b5a4a');
  box(420, 120, 280, 130, 'ガスタービン (6 段)', '#5b6063');
  box(940, 140, 200, 110, '発電機', '#4a5a6a');
  box(460, 330, 180, 140, '再生器', '#5b6063');
  box(700, 500, 160, 100, '前置冷却器', '#4a6a6a');
  box(220, 500, 160, 100, '圧縮機 (20 段)', '#5b6063');
  box(820, 330, 120, 70, 'バイパス弁', '#6a6a4a');
  box(1000, 420, 180, 90, 'He 貯蔵タンク', '#5a5a6a');
  el('line', { x1: 700, y1: 185, x2: 940, y2: 185, stroke: '#c8c4b0', 'stroke-width': 6 });
  el('text', { x: 820, y: 178, 'text-anchor': 'middle' }, '一軸 3600 rpm');
  val('tOut', 340, 160); val('tIn', 320, 350); val('tTo', 600, 300); val('tRec', 720, 420); val('tCi', 540, 585); val('tCo', 340, 440);
  val('mw', 1040, 230); val('rpm', 820, 205); val('by', 880, 390); val('inv', 1090, 475); val('pw', 180, 210); val('p', 180, 240);
  el('text', { x: 760, y: 302, 'text-anchor': 'middle' }, 'バイパス'); el('polyline', { points: '1090,510 1090,640 540,640 540,560', fill: 'none', stroke: '#9a8ab8', 'stroke-width': 3, 'stroke-dasharray': '8 5' });
  setInterval(function () {
    var g = S().getState(), vis = function (id) { return $(id).style.display !== 'none'; };
    if (vis('sysTab')) {
      V.tOut.textContent = fmt(g.tCoreOut) + ' ℃'; V.tIn.textContent = fmt(g.tCoreIn) + ' ℃'; V.tTo.textContent = fmt(g.tTurbOut) + ' ℃'; V.tRec.textContent = fmt(g.tRecHotIn) + ' ℃';
      V.tCi.textContent = fmt(g.tCompIn, 1) + ' ℃'; V.tCo.textContent = fmt(g.tCompOut) + ' ℃'; V.mw.textContent = fmt(g.elecMW) + ' MWe'; V.rpm.textContent = fmt(g.rpm) + ' rpm';
      V.by.textContent = fmt(g.bypass * 100) + ' %'; V.inv.textContent = '在庫 ' + fmt(g.inv * 100) + ' %'; V.pw.textContent = fmt(g.powerFrac * 100, 1) + ' %'; V.p.textContent = fmt(g.p, 2) + ' MPa';
    }
  }, 500);
})();
(function () { var q = new URLSearchParams(location.search).get('ic'); if (!q) return; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x.dataset.ic === q); }); })();

/* 調節計 (PPSMA) */
(function () {
  if (!window.PPSMA) return;
  PPSMA.sim(function () { return window.gthtrSim && window.gthtrSim(); });
  PPSMA.opt({ dig: 'dwin num' });
  PPSMA.add({ id: 'g10to', kind: 'sp', name: '炉出口温度 設定', tag: '13-12', lo: 400, hi: 900, labels: [400, 650, 900], unit: '℃', dec: 0, cells: 4,
    sp: function (s) { return s.tOutSet; }, pv: function (s) { return s.getState().tCoreOut; },
    dn: function (s) { s.setTOutSet(s.tOutSet - 5); }, up: function (s) { s.setTOutSet(s.tOutSet + 5); } });
  PPSMA.add({ id: 'g10iv', name: 'インベントリ', tag: '22-02', auto: true, stroke: 20, ramp: 60,
    get: function (s) { return s.invTarget; }, set: function (s, v) { s.setInv(v); },
    isAuto: function (s) { return s.invAuto; }, setAuto: function (s, on) { if (on) s.setInvAuto(true); else s.setInv(s.invTarget); } });
  PPSMA.add({ id: 'g10by', name: 'バイパス弁', tag: '22-22', auto: true, stroke: 8, ramp: 20,
    get: function (s) { return s.bypass; }, set: function (s, v) { s.setBypass(v); },
    isAuto: function (s) { return s.bypassAuto; }, setAuto: function (s, on) { if (on) s.setBypassAuto(true); else s.setBypass(s.bypass); } });
  PPSMA.add({ id: 'g10ld', kind: 'sp', name: '負荷設定', tag: '51-21', lo: 0, hi: 300, labels: [0, 150, 300], unit: 'MW', dec: 0, cells: 4,
    sp: function (s) { return s.loadSet; }, pv: function (s) { return s.getState().elecMW; },
    dn: function (s) { s.setLoad(s.loadSet - 5); }, up: function (s) { s.setLoad(s.loadSet + 5); } });
  PPSMA.add({ id: 'g10lr', kind: 'sp', name: '負荷変化率', tag: '51-22', lo: 0, hi: 10, labels: [0, 5, 10], unit: 'MW/s', dec: 1, cells: 4,
    sp: function (s) { return s.loadRate; }, pv: function (s) { return s.loadRate; },
    dn: function (s) { s.setLoadRate(s.loadRate - 0.5); }, up: function (s) { s.setLoadRate(s.loadRate + 0.5); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { PPSMA.scan(document); }); else PPSMA.scan(document);
})();
