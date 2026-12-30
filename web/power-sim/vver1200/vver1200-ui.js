/* 6号機 VVER-1200 操作盤 (engine-vver1200.js を駆動する) */
(function () {
  'use strict';
  var E = window.PowerPlantSimVVER1200;
  var DUM = document.createElement('div'); DUM.appendChild(document.createTextNode(''));
  var $ = function (id) { return document.getElementById(id) || DUM; };
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return /^(hotStandby|hotZero)$/.test(q) ? 'hotZero' : q === 'cold' ? q : 'rated'; })(), sim = E.createSimulator(icId), rate = 1, simT = 0, hist = [];
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return PPPut.F(d || 0).format(n); }
  function hms(t) { t = Math.max(0, Math.floor(t || 0)); return [t / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':'); }
  function avg(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
  window.vverSim = function () { return sim; };
  window.vverFmt = fmt; window.vverHms = hms;

  // ---------------- 指示
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 104, 1],
    ['21-11', '炉入口 温度', '℃', 260, 340, function (g) { return g.tIn; }, null, 1],
    ['21-12', '炉出口 温度', '℃', 260, 340, function (g) { return g.tOut; }, 330, 1],
    ['33-11', '1 次 圧力', 'MPa', 12, 18, function (g) { return g.p1; }, 16.8, 2],
    ['41-10', '主蒸気 圧力', 'MPa', 4, 8, function (g) { return g.steamP; }, 7.3, 2],
    ['51-11', '電気出力', 'MW', 0, 1300, function (g) { return g.elecMW; }, null, 0]
  ];
  var stripEls = [];
  STRIPS.forEach(function (s) {
    var row = document.createElement('div'); row.className = 'strip';
    var rz = s[6] != null ? '<div class="rz" style="left:' + ((s[6] - s[3]) / (s[4] - s[3]) * 100) + '%;right:0"></div>' : '';
    row.innerHTML = '<span class="tg">' + s[0] + '</span><span class="lb">' + s[1] + '</span><div class="scale" data-range="' + s[3] + ',' + s[4] + '">' + rz + '<div class="ptr"></div></div><div class="dwin num"><span>0</span><small>' + s[2] + '</small></div>';
    $('strips').appendChild(row); stripEls.push({ ptr: row.querySelector('.ptr'), val: row.querySelector('.dwin span') });
  });
  // 加圧器・SG 4 基の水位(js/levels.js。3号機の原子炉水位と同じ形)。SG の数字の窓は 4 基の平均
  PPLev.add($('strips'), 8, [{ key: 'pzr', shape: 'pzr', tag: '33-15', name: '加圧器水位', w: .52, lo: 0, hi: 100, maj: [0, 50, 100], step: 10, red: [null, 80], win: '<div class="dwin num"><span id="lvPzr">0</span><small>%</small></div>' },
    { key: 'sg', shape: 'sg', tag: '36-10', name: 'SG水位', w: .48, lo: -1.5, hi: 1.5, maj: [-1.5, 0, 1.5], step: .5, red: [null, 0.5], win: '<div class="dwin num"><span id="lvSg">0</span><small>m</small></div>' }]);

  // ---------------- 警報
  var ALARMS = [
    ['N_HI', '出力 高'], ['PERIOD', '周期 短'], ['P1_HI', '1次圧 高'], ['P1_LO', '1次圧 低'],
    ['PZR_LVL_HI', '加圧器水位 高'], ['PZR_LVL_LO', '加圧器水位 低'], ['SUBCOOL_LO', 'サブクール 低'], ['FLOW_LO', '1次流量 低'],
    ['SG_LVL_LO', 'SG 水位 低'], ['SG_LVL_HI', 'SG 水位 高'], ['STEAM_P_HI', '主蒸気圧 高'], ['STEAM_P_LO', '主蒸気圧 低'],
    ['PRV', '加圧器 安全弁'], ['SV', 'SG 安全弁'], ['BRU_A', 'БРУ-А 開'], ['BRU_K', 'БРУ-К 開'],
    ['GR10_LO', '第10群 下限'], ['BORON_LO', 'ホウ酸 低'], ['PZ2', 'ПЗ-2 引抜阻止'], ['PZ1', 'ПЗ-1'],
    ['UPZ', 'УПЗ 作動'], ['TG_TRIP', 'TG トリップ'], ['HPI', '高圧注入'], ['AZ', 'АЗ 作動'],
    ['VAC_LO', '復水器真空 低'],
    ['IA_LO', '計装空気圧 低'], ['VLV_FAULT', '弁 固着'], ['PUMP_GUARD', 'ポンプ 異常'], ['CP_STOP', '復水ポンプ 停止'], ['HW_LO', 'ホットウェル 水位低'], ['DA_LO', '脱気器 水位低'], ['GRID_LOST', '外部電源 喪失'], ['DG_FAIL', 'ディーゼル 故障'], ['VE_DP', '排気HEPA 差圧高'], ['VE_RAD', '排気 放射線高'], ['WATER_HAMMER', '主蒸気管 水撃'], ['MS_THERM', '主蒸気管 熱応力'], ['RHR_OVERPRESS', '余熱除去 過圧'], ['GCN_DAMAGE', '1次ポンプ 破損'], ['FWP_DAMAGE', '給水ポンプ 破損']
  ];
  var HEAVY = { AZ: 1, PZ1: 1, UPZ: 1, PERIOD: 1, P1_LO: 1, PRV: 1, HPI: 1, SUBCOOL_LO: 1, GCN_DAMAGE: 1, FWP_DAMAGE: 1 };
  var almEls = {}, lat = PPPut.latch('main'), testUntil = 0;   // 停止・待機の状態で始めた時に、もう出ている警報は確認済みから始める(点灯だけ。下の g.t < 2。2026-12-23 ユーザーの指示)
  ALARMS.forEach(function (a) { var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d; });
  while ($('alarms').children.length % 7) { var z = document.createElement('div'); z.className = 'atile'; $('alarms').appendChild(z); }   // 空きの窓で段をそろえる
  $('almAck').onclick = function () { lat.ack(); window.buzzerSilenced = true; };
  $('buzOff').onclick = function () { window.buzzerSilenced = true; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- ポンプ
  var pEls = [];
  for (var i = 0; i < 4; i++) (function (i) {
    var r = document.createElement('div');
    r.innerHTML = '<span class="lbl">ГЦН-' + (i + 1) + '</span><button class="grn">起動</button><button>停止</button><div class="dwin num"><span>0</span><small>rpm</small></div>';
    var b = r.querySelectorAll('button'); b[0].onclick = function () { sim.pumpStart(i); }; b[1].onclick = function () { sim.pumpStop(i); };
    $('pOps').appendChild(r); pEls.push({ b: b, val: r.querySelector('.dwin span') });
  })(i);

  // ---------------- 操作 (data-a)
  var ACT = {
    psDn5: function (s) { s.setPowerSet(s.powerSet - 0.05); }, psDn: function (s) { s.setPowerSet(s.powerSet - 0.01); },
    psUp: function (s) { s.setPowerSet(Math.max(s.powerSet, 0.01) + 0.01); }, psUp5: function (s) { s.setPowerSet(Math.max(s.powerSet, 0.01) + 0.05); },
    rr: function (s, b) { s.setRampRate(+b.dataset.v); document.querySelectorAll('[data-a="rr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    armOn: function (s) { s.setArm(true); }, armOff: function (s) { s.setArm(false); },
    armN: function (s) { s.setArmMode('N'); }, armT: function (s) { s.setArmMode('T'); },
    dil: function (s) { s.setMakeup('dilute', s.boronRate || undefined); }, bor: function (s) { s.setMakeup('borate', s.boronRate || undefined); }, mkOff: function (s) { s.setMakeup('off'); },
    mkr: function (s, b) { var m = s.makeup; s.boronRate = +b.dataset.v; if (m !== 'off') s.setMakeup(m, +b.dataset.v); document.querySelectorAll('[data-a="mkr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    fwpOn0: function (s) { s.feedPump(0, true); }, fwpOff0: function (s) { s.feedPump(0, false); }, fwpOn1: function (s) { s.feedPump(1, true); }, fwpOff1: function (s) { s.feedPump(1, false); }, fwpOn2: function (s) { s.feedPump(2, true); }, fwpOff2: function (s) { s.feedPump(2, false); },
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
  // 制御棒: 押している間だけ動く(js/rodhold.js)
  PPRodHold.add('[data-a="g10In"],[data-bact="g10-in"]', function () { sim.rodMove(9, -1); }, function () { sim.rodStop(9); });
  PPRodHold.add('[data-a="g10Out"],[data-bact="g10-out"]', function () { sim.rodMove(9, 1); }, function () { sim.rodStop(9); });
  PPRodHold.add('[data-bact="seq-in"]', function () { sim.rodSeq(-1); }, function () { sim.rodSeq(0); });
  PPRodHold.add('[data-bact="seq-out"]', function () { sim.rodSeq(1); }, function () { sim.rodSeq(0); });
  document.getElementById('board').addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](sim, b); });
  var azOpen = false, azCover = PPCover($('azGuard'), function () { azOpen = !azOpen; azCover.set(azOpen); $('azBtn').disabled = !azOpen; }); azCover.set(false); $('azBtn').disabled = true;
  $('azBtn').onclick = function () { sim.tripAZ('手動'); };

  // マルチプレイ (js/mp-plant.js) が、ホストの画面の変数をそろえるための出し入れ
  window.vver1200Mp = {
    sim: function () { return sim; }, ic: function () { return icId; }, init: function (id) { var b = document.querySelector('.icbtn[data-ic="' + id + '"]'); if (b) b.onclick(); },
    get: function (k) { return k === 'rate' ? rate : azOpen; },
    set: function (k, v) {
      if (k === 'rate' && isFinite(v)) { rate = +v; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', +x.dataset.r === rate); }); }
      if (k === 'azOpen' && typeof v === 'boolean' && v !== azOpen) { azOpen = v; azCover.set(v); $('azBtn').disabled = !v; }
    }
  };

  // ---------------- 設定・模擬速度・タブ
  $('setBtn').onclick = function () { $('setPop').hidden = !$('setPop').hidden; };
  Array.prototype.forEach.call(document.querySelectorAll('.icbtn'), function (b) {
    b.onclick = function () { icId = b.dataset.ic; sim = E.createSimulator(icId); hist = []; simT = 0; lat.reset(); window.buzzerSilenced = false; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.rateBtn'), function (b) {
    b.onclick = function () { rate = +b.dataset.r; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  var VIEWS = ['main', 'nis', 'pri', 'tb', 'saf', 'rec', 'sys'];
  Array.prototype.forEach.call(document.querySelectorAll('#tabs .tabbtn'), function (b) {
    b.onclick = function () {
      document.querySelectorAll('#tabs .tabbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
      VIEWS.forEach(function (v) { $(v + 'Tab').style.display = v === b.dataset.view ? '' : 'none'; });
      if (window.PPBoard4 && PPBoard4.on()) PPBoard4.show(b.dataset.view);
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
    // 色か棒の位置が変わった時だけ描き直す
    if (PPPut.same(cm, [fa.map(function (f) { var p = (1.12 - 0.5 * Math.pow(f.d / 7.5, 2)) * g.powerFrac; return p > 0.95 ? 4 : p > 0.75 ? 3 : p > 0.4 ? 2 : p > 0.05 ? 1 : 0; }).join(''), g.rod.map(function (r) { return r.toFixed(3); }).join()])) return;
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
    if (window.PPMimic && PPMimic.trend && !document.body.classList.contains("sim-mobile")) return PPMimic.trend(rc, hist, [{ label: "中性子出力", color: "#c22e1f", lo: 0, hi: 120, unit: "%", get: function (p) { return p.n; } }, { label: "出口温度", color: "#2456a8", lo: 260, hi: 340, unit: "℃", get: function (p) { return p.t; } }, { label: "主蒸気圧", color: "#2e7d32", lo: 4, hi: 8, unit: "MPa", get: function (p) { return p.p; } }], 600, "at");
    var rh = rc.clientHeight, rw = rc.clientWidth; if (rh > 20 && (rc.height !== rh || rc.width !== rw)) { rc.height = rh; rc.width = rw; }
    if (PPPut.same(rc, [hist.length, hist[hist.length - 1], hist[0]])) return;
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 260) / 80; }], ['#2e7d32', function (p) { return (p.p - 4) / 4; }]].forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke();
    });
  }

  // 押ボタンの光り方 (css/panel-std.css): 運転中は「起動」、停止中は「停止」。回り上がり・惰性で回り下がりの間は、光っている方が点滅
  function pumpBtns(b, on, rpm, rated) { var up = on && rpm < rated * 0.9, dn = !on && rpm > rated * 0.03; b[0].classList.toggle('on', !!on); b[0].classList.toggle('blink', !!up); b[1].classList.toggle('on', !on); b[1].classList.toggle('blink', !!dn); }
  function render() {
    var g = sim.getState();
    PPPut.T($('hMWe'), fmt(g.elecMW)); PPPut.T($('hMWt'), fmt(g.thermalMW)); PPPut.T($('hSet'), fmt(g.powerSet * 100, 1)); PPPut.T($('hClock'), hms(simT));
    PPPut.T($('tabStat'), '一次 ' + fmt(g.tIn, 1) + '/' + fmt(g.tOut, 1) + ' ℃ ' + fmt(g.p1, 2) + ' MPa  主蒸気 ' + fmt(g.steamP, 2) + ' MPa  АРМ ' + (g.armOn ? g.armMode : '切'));
    PPPut.T($('wPow'), fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 5 : 1));
    PPPut.T($('wPer'), Math.abs(g.period) >= 999 ? '∞' : fmt(g.period, 0));
    PPPut.T($('wRho'), fmt(g.rhoPcm.total, 1)); PPPut.T($('wB'), fmt(g.boron, 2));
    PPLev.set({ pzr: [g.pzrLevel * 100], sg: g.sgLevel }); PPPut.T($('lvPzr'), fmt(g.pzrLevel * 100, 0)); PPPut.T($('lvSg'), fmt((g.sgLevel[0] + g.sgLevel[1] + g.sgLevel[2] + g.sgLevel[3]) / 4, 2));
    PPPut.S($('barG19'), 'left', PPPut.P((avg(g.rod.slice(0, 9)) * 100))); PPPut.T($('barG19V'), Math.round(avg(g.rod.slice(0, 9)) * 100)); PPPut.S($('barG10'), 'left', PPPut.P((g.rod[9] * 100)));
    PPPut.S($('barG1112'), 'left', PPPut.P((avg(g.rod.slice(10)) * 100))); PPPut.T($('barG1112V'), Math.round(avg(g.rod.slice(10)) * 100)); PPPut.S($('barXe'), 'left', PPPut.P(Math.min(100, g.xeRel / 2.5 * 100)));
    STRIPS.forEach(function (s, i) { var v = s[5](g); PPPut.S(stripEls[i].ptr, 'left', PPPut.P(Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)))); PPPut.T(stripEls[i].val, fmt(v, s[7])); });
    var test = Date.now() < testUntil;
    for (var k in almEls) { var on = lat.step(k, g.alarms[k] ? 1 : 0, icId !== 'rated' && g.t < 2) || test; var e = almEls[k], ac = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') + (lat.blink(k) && !test ? ' blink' : '') : ''); if (e.className !== ac) e.className = ac; }   // 点滅は CSS (panel-std.css)。印は消さない
    if (lat.fresh()) window.buzzerSilenced = false; $('buzOff').classList.toggle('on', !!window.buzzerSilenced);
    g.pumpOn.forEach(function (o, i) { pumpBtns(pEls[i].b, o, g.pumpRpm[i], sim.def.pumpRpmRated); PPPut.T(pEls[i].val, fmt(g.pumpRpm[i])); });
    PPPut.T($('wPs'), fmt(g.powerSet * 100, 1));
    $('bArmOn').classList.toggle('on', g.armOn); $('bArmOff').classList.toggle('on', !g.armOn);
    $('bArmN').classList.toggle('on', g.armMode === 'N'); $('bArmT').classList.toggle('on', g.armMode === 'T');
    $('bSpotOn').classList.toggle('on', !!g.spot); $('bSpotOff').classList.toggle('on', !g.spot); $('bRhrOn').classList.toggle('on', !!g.rhrOn); $('bRhrOff').classList.toggle('on', !g.rhrOn);
    PPRodHold.lamp('g10M', g.rod[9], '[data-a="g10Out"]', '[data-a="g10In"]');
    for (var fi = 0; fi < 3; fi++) { $('fwpOn' + fi).classList.toggle('on', g.fwOn[fi]); $('fwpOff' + fi).classList.toggle('on', !g.fwOn[fi]); } $('cwOn').classList.toggle('on', !!g.cwOn); $('cwOff').classList.toggle('on', !g.cwOn); [0, 1500, 3000].forEach(function (r) { $('bSpd' + r).classList.toggle('on', g.speedTarget === r || (r === 1500 && g.speedTarget > 0 && g.speedTarget < 3000)); }); $('bFwA').classList.toggle('on', g.feedAuto); $('bFwM').classList.toggle('on', !g.feedAuto);
    $('bBkA').classList.toggle('on', g.bruKAuto); $('bBkM').classList.toggle('on', !g.bruKAuto); PPPut.T($('wBkN'), fmt(g.bruK * 100));
    if ($('wG10') && $('wG10') !== DUM) PPPut.T($('wG10'), fmt(g.rod[9] * 100, 1));
    if ($('wXeV') && $('wXeV') !== DUM) PPPut.T($('wXeV'), fmt(g.xeRel, 2));
    // トリップ・停止の押ボタンは、作動している間 光る(2026-12-28 ユーザーの指摘「GTトリップボタンが光らない」)
    $('tgTrip').classList.toggle('on', !!g.tgTripped); $('azBtn').classList.toggle('on', !!g.scram); if ($('upzBtn')) $('upzBtn').classList.toggle('on', !!g.upz);
    PPPut.C($('tgLamp'), 'lamp ' + (g.tgTripped ? 'g' : 'r')); PPPut.C($('cbLamp'), 'lamp ' + (g.brk ? 'r' : 'g'));
    PPPut.H($('wRpm'), fmt(g.rpm) + ' <small>rpm</small>'); PPPut.T($('wLd'), fmt(g.loadSet));
    $('bPzA').classList.toggle('on', g.pzrAuto); $('bPzM').classList.toggle('on', !g.pzrAuto); PPPut.T($('wP1'), fmt(g.p1, 2));
    
    PPPut.H($('evlog'), g.events.slice(-14).reverse().map(function (ev) { return hms(ev.t) + ' ' + ev.msg; }).join('<br>'));
    if (PPBoard4.seen('mainTab')) { drawCore(g); drawRec(); }
  }
  var acc = 0, last = performance.now();
  function loop(now) {
    var dt = Math.min(0.5, (now - last) / 1000); last = now;
    if (rate > 0) { for (var k = Math.max(1, Math.ceil(rate / 20)), i = 0; i < k; i++) sim.step(dt / k, rate); /* ×100 は 1 こまを 5 つに分け、刻みを ×20 と同じにする */ simT = sim.t; acc += dt * rate; if (acc >= 2) { acc = 0; var g = sim.getState(); hist.push({ at: g.t, n: g.powerFrac * 100, t: g.tOut, p: g.steamP }); if (hist.length > 300) hist.shift(); } }
    if (PPPut.due(now)) render(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

/* 系統盤の絵は js/np-sysdiag.js */
(function () { var q = new URLSearchParams(location.search).get('ic'); if (!q) return; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x.dataset.ic === q); }); })();

(function () {
  if (!window.PPSMA) return;
  PPSMA.sim(function () { return window.vverSim && window.vverSim(); });
  PPPut.blockSound(window.vverSim);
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
  PPSMA.add({ id: 'v9bp', kind: 'sp', name: '圧力設定', tag: '42-15', lo: 4, hi: 8, labels: [4, 6, 8], unit: 'MPa', dec: 2, cells: 4,
    sp: function (s) { return s._bySet(); }, pv: function (s) { return s.steamP; }, dn: function (s) { s.bypSetMove(-0.02); }, up: function (s) { s.bypSetMove(0.02); } });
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
