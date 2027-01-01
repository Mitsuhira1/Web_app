/* 5号機 CANDU 6 操作盤 (engine-candu6.js を駆動する) */
(function () {
  'use strict';
  var E = window.PowerPlantSimCANDU6;
  var $ = function (id) { return document.getElementById(id); };
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return /^(hotStandby|hotZero)$/.test(q) ? 'hotStandby' : q === 'cold' ? q : 'rated'; })(), sim = E.createSimulator(icId), rate = 1, simT = 0, hist = [];
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return PPPut.F(d || 0).format(n); }
  function hms(t) { t = Math.max(0, Math.floor(t || 0)); return [t / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':'); }
  window.candu6Sim = function () { return sim; };
  window.candu6Fmt = fmt; window.candu6Hms = hms;

  // ---------------- 指示
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 103, 1],
    ['21-11', '入口ヘッダ', '℃', 200, 320, function (g) { return g.tIn; }, null, 0],
    ['21-12', '出口ヘッダ', '℃', 200, 330, function (g) { return g.tOut; }, 312, 0],
    ['33-11', '1 次 圧力', 'MPa', 6, 12, function (g) { return g.htP; }, 10.3, 2],
    ['41-11', '主蒸気 圧力', 'MPa', 0, 6, function (g) { return g.steamP; }, 5.1, 2],
    ['51-11', '電気出力', 'MW', 0, 800, function (g) { return g.elecMW; }, null, 0]
  ];
  var stripEls = [];
  STRIPS.forEach(function (s) {
    var row = document.createElement('div'); row.className = 'strip';
    var rz = s[6] != null ? '<div class="rz" style="left:' + ((s[6] - s[3]) / (s[4] - s[3]) * 100) + '%;right:0"></div>' : '';
    row.innerHTML = '<span class="tg">' + s[0] + '</span><span class="lb">' + s[1] + '</span><div class="scale" data-range="' + s[3] + ',' + s[4] + '">' + rz + '<div class="ptr"></div></div><div class="dwin num"><span>0</span><small>' + s[2] + '</small></div>';
    $('strips').appendChild(row); stripEls.push({ ptr: row.querySelector('.ptr'), val: row.querySelector('.dwin span') });
  });
  // 加圧器・SG 4 基の水位(js/levels.js。3号機の原子炉水位と同じ形)。SG の数字の窓は 4 基の平均
  PPLev.add($('strips'), 8, [{ key: 'pzr', shape: 'pzr', tag: '33-12', name: '加圧器水位', w: .52, lo: 0, hi: 100, maj: [0, 50, 100], step: 10, red: [null, 85], win: '<div class="dwin num"><span id="lvPzr">0</span><small>%</small></div>' },
    { key: 'sg', shape: 'sg', tag: '36-02', name: 'SG水位', w: .48, lo: -2, hi: 2, maj: [-2, 0, 2], step: .5, red: [null, 0.8], win: '<div class="dwin num"><span id="lvSg">0</span><small>m</small></div>' }]);

  // ---------------- 警報
  var ALARMS = [
    ['N_HI', '出力 高'], ['ROP', '局所過出力'], ['LOGRATE', '対数率 高'], ['HT_P_HI', '1次圧 高'],
    ['HT_P_LO', '1次圧 低'], ['PZR_LVL_LO', '加圧器水位 低'], ['PZR_LVL_HI', '加圧器水位 高'], ['HT_FLOW_LO', '1次流量 低'],
    ['SG_LVL_LO', 'SG 水位 低'], ['SG_LVL_HI', 'SG 水位 高'], ['STEAM_P_HI', '主蒸気圧 高'], ['STEAM_P_LO', '主蒸気圧 低'],
    ['MOD_T_HI', '減速材 温度高'], ['LRV', '液体逃し弁 開'], ['SV', '安全弁 吹出'], ['VOID', 'チャネル ボイド'],
    ['LZC_HI', 'ゾーン水位 高'], ['LZC_LO', 'ゾーン水位 低'], ['XE_OVR', '調整棒 引抜中'], ['SETBACK', 'セットバック'],
    ['STEPBACK', 'ステップバック'], ['TG_TRIP', 'TG トリップ'], ['SDS1', 'SDS1 作動'], ['SDS2', 'SDS2 作動'],
    ['VAC_LO', '復水器真空 低'],
    ['IA_LO', '計装空気圧 低'], ['VLV_FAULT', '弁 固着'], ['PUMP_GUARD', 'ポンプ 異常'], ['CP_STOP', '復水ポンプ 停止'], ['HW_LO', 'ホットウェル 水位低'], ['DA_LO', '脱気器 水位低'], ['GRID_LOST', '外部電源 喪失'], ['DG_FAIL', 'ディーゼル 故障'], ['VE_DP', '排気HEPA 差圧高'], ['VE_RAD', '排気 放射線高'], ['WATER_HAMMER', '主蒸気管 水撃'], ['MS_THERM', '主蒸気管 熱応力'], ['SDC_OVERPRESS', 'SDC 過圧'], ['HTP_DAMAGE', '1次ポンプ 破損'], ['FWP_DAMAGE', '給水ポンプ 破損']
  ];
  var HEAVY = { ROP: 1, LOGRATE: 1, SDS1: 1, SDS2: 1, HT_P_LO: 1, STEPBACK: 1, LRV: 1, HTP_DAMAGE: 1, FWP_DAMAGE: 1 };
  var almEls = {}, lat = PPPut.latch('main'), testUntil = 0;   // 停止・待機の状態で始めた時に、もう出ている警報は確認済みから始める(点灯だけ。下の g.t < 2。2026-12-23 ユーザーの指示)
  ALARMS.forEach(function (a) { var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d; });
  ALARMS.forEach(function (a) { if (a[1] === 'ステップバック') almEls[a[0]].style.setProperty('letter-spacing', '-1px', 'important'); });
  while ($('alarms').children.length % 7) { var z = document.createElement('div'); z.className = 'atile'; $('alarms').appendChild(z); }   // 空きの窓で段をそろえる
  $('almAck').onclick = function () { lat.ack(); window.buzzerSilenced = true; };
  $('buzOff').onclick = function () { window.buzzerSilenced = true; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- ポンプ
  var pEls = [];
  for (var i = 0; i < 4; i++) (function (i) {
    var r = document.createElement('div');
    r.innerHTML = '<span class="lbl">HTP-' + (i + 1) + '</span><button class="grn">起動</button><button>停止</button><div class="dwin num"><span>0</span><small>rpm</small></div>';
    var b = r.querySelectorAll('button'); b[0].onclick = function () { sim.pumpStart(i); }; b[1].onclick = function () { sim.pumpStop(i); };
    $('pOps').appendChild(r); pEls.push({ b: b, val: r.querySelector('.dwin span') });
  })(i);

  // ---------------- 操作 (data-a)
  var ACT = {
    psDn5: function (s) { s.setPowerSet(s.powerSet - 0.05); }, psDn: function (s) { s.setPowerSet(s.powerSet - 0.01); },
    psUp: function (s) { s.setPowerSet(s.powerSet + 0.01); }, psUp5: function (s) { s.setPowerSet(s.powerSet + 0.05); },
    rr: function (s, b) { s.setRampRate(+b.dataset.v); document.querySelectorAll('[data-a="rr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    modeN: function (s) { s.setMode('normal'); }, modeA: function (s) { s.setMode('alternate'); },
    rrsA: function (s) { s.setRrsAuto(true); }, rrsM: function (s) { s.setRrsAuto(false); s.lzcManual = s.lzc; },
    lzDn: function (s) { s.setLzc((s.lzcManual != null ? s.lzcManual : s.lzc) - 0.05); }, lzUp: function (s) { s.setLzc((s.lzcManual != null ? s.lzcManual : s.lzc) + 0.05); },
    
    fwpOn0: function (s) { s.feedPump(0, true); }, fwpOff0: function (s) { s.feedPump(0, false); }, fwpOn1: function (s) { s.feedPump(1, true); }, fwpOff1: function (s) { s.feedPump(1, false); }, fwpOn2: function (s) { s.feedPump(2, true); }, fwpOff2: function (s) { s.feedPump(2, false); },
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
    sdcOn: function (s) { s.setSdc(true); }, sdcOff: function (s) { s.setSdc(false); }, gss: function (s) { s.gssRemove(); }, gssSet: function (s) { s.gssApply(); },
    purOn: function (s) { s.purify(true); }, purOff: function (s) { s.purify(false); },
    fvDn: function (s, b) { var k = +b.dataset.i; s.setFeedValve(k, s.feedValve[k] - 0.05); }, fvUp: function (s, b) { var k = +b.dataset.i; s.setFeedValve(k, s.feedValve[k] + 0.05); },
    pStart: function (s, b) { s.pumpStart(+b.dataset.i); }, pStop: function (s, b) { s.pumpStop(+b.dataset.i); },
    adjIn: function (s, b) { s.adjust(+b.dataset.i, true); }, adjOut: function (s, b) { s.adjust(+b.dataset.i, false); }
  };
  window.candu6Act = ACT;
  // 調整棒・MCA: 押している間だけ動く(js/rodhold.js)
  PPRodHold.add('[data-a="mcaIn"],[data-bact="mca-in"]', function () { sim.mcaMove(true); }, function () { sim.mcaStop(); });
  PPRodHold.add('[data-a="mcaOut"],[data-bact="mca-out"]', function () { sim.mcaMove(false); }, function () { sim.mcaStop(); });
  PPRodHold.add('[data-bact="adj-in"]', function () { sim.adjAll(true); }, function () { sim.adjStop(); });
  PPRodHold.add('[data-bact="adj-out"]', function () { sim.adjAll(false); }, function () { sim.adjStop(); });
  document.getElementById('board').addEventListener('click', function (e) { var b = e.target.closest('button[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](sim, b); });
  var azOpen = false, azCover = PPCover($('azGuard'), function () { azOpen = !azOpen; azCover.set(azOpen); $('azBtn').disabled = !azOpen; }); azCover.set(false); $('azBtn').disabled = true;
  $('azBtn').onclick = function () { sim.tripSDS1('手動'); };

  // マルチプレイ (js/mp-plant.js) が、ホストの画面の変数をそろえるための出し入れ
  window.candu6Mp = {
    sim: function () { return sim; }, ic: function () { return icId; }, init: function (id) { var b = document.querySelector('.icbtn[data-ic="' + id + '"]'); if (b) b.onclick(); },
    get: function (k) { return k === 'rate' ? rate : azOpen; },
    set: function (k, v) {
      if (k === 'rate' && isFinite(v)) { rate = +v; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', +x.dataset.r === rate); }); }
      if (k === 'azOpen' && typeof v === 'boolean' && v !== azOpen) { azOpen = v; azCover.set(v); $('azBtn').disabled = !v; }
    }
  };

  // ---------------- 設定・模擬速度
  $('setBtn').onclick = function () { $('setPop').hidden = !$('setPop').hidden; };
  Array.prototype.forEach.call(document.querySelectorAll('.icbtn'), function (b) {
    b.onclick = function () { icId = b.dataset.ic; sim = E.createSimulator(icId); hist = []; simT = 0; lat.reset(); window.buzzerSilenced = false; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.rateBtn'), function (b) {
    b.onclick = function () { rate = +b.dataset.r; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  // タブ
  var VIEWS = ['main', 'nis', 'pri', 'tb', 'saf', 'rec', 'sys'];
  Array.prototype.forEach.call(document.querySelectorAll('#tabs .tabbtn'), function (b) {
    b.onclick = function () {
      document.querySelectorAll('#tabs .tabbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
      VIEWS.forEach(function (v) { $(v + 'Tab').style.display = v === b.dataset.view ? '' : 'none'; });
      if (window.PPBoard4 && PPBoard4.on()) PPBoard4.show(b.dataset.view);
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
    var col = ch.map(function (c) {
      var zone = Math.floor((Math.atan2(c.y, c.x) + Math.PI) / (2 * Math.PI) * 7) % 7 + (c.y > 0 ? 7 : 0);
      var f = (1.08 - 0.42 * Math.pow(c.d / 11, 2)) * (1 - (g.lzcZone[zone % 14] - g.lzc) * 0.6) * g.powerFrac;
      return f > 0.95 ? '#c25e1e' : f > 0.75 ? '#cf8433' : f > 0.4 ? '#c9b458' : f > 0.05 ? '#8b957f' : '#6d7a86';
    });
    if (PPPut.same(cm, [col.join()])) return;   // 色が変わった時だけ描き直す(380 本を毎フレーム塗り直していた)
    var w = cm.width, h = cm.height; cx.fillStyle = '#565b54'; cx.fillRect(0, 0, w, h);
    var sc = 7.6;
    cx.strokeStyle = '#8a9096'; cx.lineWidth = 2; cx.beginPath(); cx.arc(w / 2, h / 2, 11.4 * sc, 0, 6.3); cx.stroke();
    ch.forEach(function (c, i) {
      cx.fillStyle = col[i];
      cx.fillRect(w / 2 + c.x * sc - sc * 0.4, h / 2 + c.y * sc * 0.72 - sc * 0.3, sc * 0.8, sc * 0.6);
    });
  }
  var rc = $('rec'), rx = rc.getContext('2d');
  function drawRec() {
    if (window.PPMimic && PPMimic.trend && !document.body.classList.contains("sim-mobile")) return PPMimic.trend(rc, hist, [{ label: "中性子出力", color: "#c22e1f", lo: 0, hi: 120, unit: "%", get: function (p) { return p.n; } }, { label: "出口温度", color: "#2456a8", lo: 200, hi: 330, unit: "℃", get: function (p) { return p.t; } }, { label: "主蒸気圧", color: "#2e7d32", lo: 0, hi: 6, unit: "MPa", get: function (p) { return p.p; } }], 600, "at");
    var rh = rc.clientHeight, rw = rc.clientWidth; if (rh > 20 && (rc.height !== rh || rc.width !== rw)) { rc.height = rh; rc.width = rw; }
    if (PPPut.same(rc, [hist.length, hist[hist.length - 1], hist[0]])) return;
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 200) / 130; }], ['#2e7d32', function (p) { return p.p / 6; }]].forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke();
    });
  }

  // 押ボタンの光り方 (css/panel-std.css): 運転中は「起動」、停止中は「停止」。回り上がり・惰性で回り下がりの間は、光っている方が点滅
  function pumpBtns(b, on, rpm, rated) { var up = on && rpm < rated * 0.9, dn = !on && rpm > rated * 0.03; b[0].classList.toggle('on', !!on); b[0].classList.toggle('blink', !!up); b[1].classList.toggle('on', !on); b[1].classList.toggle('blink', !!dn); }
  function render() {
    var g = sim.getState();
    PPPut.T($('hMWe'), fmt(g.elecMW)); PPPut.T($('hMWt'), fmt(g.thermalMW)); PPPut.T($('hSet'), fmt(g.powerSet * 100, 1)); PPPut.T($('hClock'), hms(simT));
    PPPut.T($('tabStat'), '一次 ' + fmt(g.tIn) + '/' + fmt(g.tOut) + ' ℃ ' + fmt(g.htP, 2) + ' MPa  主蒸気 ' + fmt(g.steamP, 2) + ' MPa  ' + (g.mode === 'normal' ? '通常モード' : '代替モード'));
    PPPut.T($('wPow'), fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 4 : 1)); PPPut.T($('wLr'), fmt(g.logRate, 2));
    PPPut.T($('wRho'), fmt(g.rhoMk.total, 2)); PPPut.T($('wXe'), fmt(g.xeRel, 2));
    var adj = g.adjBank.reduce(function (a, b) { return a + b; }, 0) / 7, mca = g.mca.reduce(function (a, b) { return a + b; }, 0) / 4;
    PPLev.set({ pzr: [g.pzrLevel * 100], sg: g.sgLevel }); PPPut.T($('lvPzr'), fmt(g.pzrLevel * 100, 0)); PPPut.T($('lvSg'), fmt((g.sgLevel[0] + g.sgLevel[1] + g.sgLevel[2] + g.sgLevel[3]) / 4, 2));
    PPPut.S($('barLZC'), 'left', PPPut.P((g.lzc * 100))); PPPut.S($('barADJ'), 'left', PPPut.P((adj * 100))); PPPut.S($('barMCA'), 'left', PPPut.P((mca * 100)));
    PPPut.S($('barS1'), 'left', PPPut.P((g.sds1 * 100))); PPPut.T($('barS1V'), Math.round(g.sds1 * 100)); PPPut.S($('barS2'), 'left', PPPut.P((g.sds2 * 100))); PPPut.T($('barS2V'), Math.round(g.sds2 * 100));
    STRIPS.forEach(function (s, i) { var v = s[5](g); PPPut.S(stripEls[i].ptr, 'left', PPPut.P(Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)))); PPPut.T(stripEls[i].val, fmt(v, s[7])); });
    var test = Date.now() < testUntil;
    for (var k in almEls) { var on = lat.step(k, g.alarms[k] ? 1 : 0, icId !== 'rated' && g.t < 2) || test; var e = almEls[k], ac = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') + (lat.blink(k) && !test ? ' blink' : '') : ''); if (e.className !== ac) e.className = ac; }   // 点滅は CSS (panel-std.css)。印は消さない
    if (lat.fresh()) window.buzzerSilenced = false; $('buzOff').classList.toggle('on', !!window.buzzerSilenced);
    g.pumpOn.forEach(function (o, i) { pumpBtns(pEls[i].b, o, g.pumpRpm[i], sim.def.pumpRpmRated); PPPut.T(pEls[i].val, fmt(g.pumpRpm[i])); });
    $('bModeN').classList.toggle('on', g.mode === 'normal'); $('bModeA').classList.toggle('on', g.mode !== 'normal');
    $('bRrsA').classList.toggle('on', g.rrsAuto); $('bRrsM').classList.toggle('on', !g.rrsAuto);
    for (var fi = 0; fi < 3; fi++) { $('fwpOn' + fi).classList.toggle('on', g.fwOn[fi]); $('fwpOff' + fi).classList.toggle('on', !g.fwOn[fi]); }
    $('cwOn').classList.toggle('on', !!sim.cwOn); $('cwOff').classList.toggle('on', !sim.cwOn);
    [0, 900, 1800].forEach(function (r) { $('bSpd' + r).classList.toggle('on', g.speedTarget === r || (r === 900 && g.speedTarget > 0 && g.speedTarget < 1800)); });
    PPPut.T($('wCdN'), fmt(g.csdv * 100));
    if ($('wLzc')) PPPut.T($('wLzc'), fmt(g.lzc * 100));
    if ($('wAdj')) PPPut.T($('wAdj'), fmt(adj * 100));
    if ($('wMca')) PPPut.T($('wMca'), fmt(mca * 100));
    // トリップ・停止の押ボタンは、作動している間 光る(2026-12-28 ユーザーの指摘「GTトリップボタンが光らない」)
    $('tgTrip').classList.toggle('on', !!g.tgTripped); $('azBtn').classList.toggle('on', !!g.sds1Tripped); if ($('sds2Btn')) $('sds2Btn').classList.toggle('on', !!g.sds2Tripped);
    PPPut.C($('tgLamp'), 'lamp ' + (g.tgTripped ? 'g' : 'r')); PPPut.C($('cbLamp'), 'lamp ' + (g.brk ? 'r' : 'g'));
    PPPut.H($('wRpm'), fmt(g.rpm) + ' <small>rpm</small>');
    $('bPzA').classList.toggle('on', sim.htPAuto); $('bPzM').classList.toggle('on', !sim.htPAuto); PPPut.T($('wHtP'), fmt(g.htP, 2));
    $('gssSet').classList.toggle('on', g.gss || g.gssIn); $('gssSet').classList.toggle('blink', !!g.gssIn); $('gssRel').classList.toggle('on', !g.gss && !g.gssIn); $('gssRel').classList.toggle('blink', !g.gss && sim._gssTo != null);
    
    $('bSdcOn').classList.toggle('on', !!g.sdcOn); $('bSdcOff').classList.toggle('on', !g.sdcOn); PPRodHold.lamp('mcaM', mca, '[data-a="mcaIn"]', '[data-a="mcaOut"]');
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
  window.__c8sim = function () { return window.candu6Sim && window.candu6Sim(); };
  PPSMA.sim(window.__c8sim);
  PPPut.blockSound(window.candu6Sim);
  PPSMA.opt({ dig: 'dwin num' });
  function avg(a) { return (a[0] + a[1] + a[2] + a[3]) / 4; }
  PPSMA.add({ id: 'c8ps', kind: 'sp', name: '出力目標', tag: '13-12', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 1, cells: 4,
    sp: function (s) { return s.powerSet * 100; }, pv: function (s) { return s.getState().powerFrac * 100; },
    dn: function (s) { s.setPowerSet(s.powerSet - 0.01); }, up: function (s) { s.setPowerSet(s.powerSet + 0.01); } });
  PPSMA.add({ id: 'c8lz', kind: 'sp', name: 'ゾーン水位 (手動)', tag: '13-13', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 0, cells: 4,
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
  PPSMA.add({ id: 'c8bp', kind: 'sp', name: '圧力設定', tag: '42-13', lo: 2, hi: 6, labels: [2, 4, 6], unit: 'MPa', dec: 2, cells: 4,
    sp: function (s) { return s._bySet(); }, pv: function (s) { return s.steamP; }, dn: function (s) { s.bypSetMove(-0.02); }, up: function (s) { s.bypSetMove(0.02); } });
  PPSMA.add({ id: 'c8as', name: 'ASDV', tag: '42-12', stroke: 15, ramp: 30,
    get: function (s) { return s.asdv; }, set: function (s, v) { s.setAsdv(v); } });
  PPSMA.add({ id: 'c8ld', kind: 'sp', name: '負荷設定', tag: '51-21', lo: 0, hi: 800, labels: [0, 400, 800], unit: 'MW', dec: 0, cells: 4,
    sp: function (s) { return s.loadSet; }, pv: function (s) { return s.getState().elecMW; },
    dn: function (s) { s.setLoad(s.loadSet - 10); }, up: function (s) { s.setLoad(s.loadSet + 10); } });
  PPSMA.add({ id: 'c8lr', kind: 'sp', name: '負荷変化率', tag: '51-22', lo: 0, hi: 10, labels: [0, 5, 10], unit: 'MW/s', dec: 1, cells: 4,
    sp: function (s) { return s.loadRate; }, pv: function (s) { return s.loadRate; },
    dn: function (s) { s.setLoadRate(s.loadRate - 0.5); }, up: function (s) { s.setLoadRate(s.loadRate + 0.5); } });
  PPSMA.add({ id: 'c8ht', kind: 'sp', name: '加圧器ヒータ', tag: '33-06', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 0, cells: 4,
    sp: function (s) { return s.pzrHeater * 100; }, pv: function (s) { return s.pzrHeater * 100; },
    dn: function (s) { s.pzrHeaters(s.pzrHeater - 0.1); }, up: function (s) { s.pzrHeaters(s.pzrHeater + 0.1); } });
  PPSMA.add({ id: 'c8bl', name: 'ブリード弁', tag: '33-07', auto: true, stroke: 10, ramp: 30,
    get: function (s) { return s.pzrBleed; }, set: function (s, v) { s.pzrBleedSet(v); },
    isAuto: function (s) { return s.htPAuto; }, setAuto: function (s, on) { s.setHtPAuto(on); } });
})();
