/* 7号機 GTHTR300 高温ガス炉 — 操作画面 (8 タブ) */
(function () {
  var E = window.PowerPlantSimGTHTR;
  var DUM = document.createElement('div'); DUM.appendChild(document.createTextNode(''));
  var $ = function (id) { return document.getElementById(id) || DUM; };
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return PPPut.F(d || 0).format(n); }
  function hms(t) { t = Math.max(0, Math.floor(t || 0)); return [t / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(function (x) { return ('0' + x).slice(-2); }).join(':'); }
  var icId = (function () { var q = new URLSearchParams(location.search).get('ic'); return /^(hotStandby|hotZero)$/.test(q) ? 'hotStandby' : q === 'cold' ? q : 'rated'; })(), sim = E.createSimulator(icId), rate = 1, hist = [], simT = 0;
  window.gthtrSim = function () { return sim; };
  window.gthtrFmt = fmt; window.gthtrHms = hms;

  // ---------------- 指示 (帯指示計)
  var STRIPS = [
    ['13-21', '中性子出力', '%', 0, 120, function (g) { return g.powerFrac * 100; }, 105, 1],
    ['21-11', '炉入口 温度', '℃', 100, 700, function (g) { return g.tCoreIn; }, null, 0],
    ['21-12', '炉出口 温度', '℃', 100, 950, function (g) { return g.tCoreOut; }, 870, 0],
    ['21-13', '燃料 温度', '℃', 0, 1500, function (g) { return g.tFuel; }, 1250, 0],
    ['22-11', 'He 圧力', 'MPa', 0, 8, function (g) { return g.p; }, 7.3, 2],
    ['22-12', 'He 流量', 'kg/s', 0, 500, function (g) { return g.flow; }, null, 0],
    ['24-11', '圧縮機 入口', '℃', 0, 60, function (g) { return g.tCompIn; }, 40, 1],
    ['51-11', '電気出力', 'MW', 0, 300, function (g) { return g.elecMW; }, null, 0]
  ];
  var stripEls = [];
  STRIPS.forEach(function (s) {
    var row = document.createElement('div'); row.className = 'strip';
    var rz = s[6] != null ? '<div class="rz" style="left:' + ((s[6] - s[3]) / (s[4] - s[3]) * 100) + '%;right:0"></div>' : '';
    row.innerHTML = '<span class="tg">' + s[0] + '</span><span class="lb">' + s[1] + '</span><div class="scale" data-range="' + s[3] + ',' + s[4] + '">' + rz + '<div class="ptr"></div></div><div class="dwin num"><span>0</span><small>' + s[2] + '</small></div>';
    $('strips').appendChild(row); stripEls.push({ ptr: row.querySelector('.ptr'), val: row.querySelector('.dwin span') });
  });

  // ---------------- 警報
  var ALARMS = [
    ['N_HI', '出力 高'], ['PERIOD', '周期 短'], ['T_OUT_HI', '炉出口 高'], ['T_OUT_LO', '炉出口 低'],
    ['FUEL_HI', '燃料温度 高'], ['GRAPH_HI', '黒鉛温度 高'], ['P_HI', 'He 圧力 高'], ['P_LO', 'He 圧力 低'],
    ['FLOW_LO', 'He 流量 低'], ['COMP_IN_HI', '圧縮機入口 高'], ['REC_HI', '再生器入口 高'], ['OVSP', '過速度'],
    ['BYPASS', 'バイパス弁 開'], ['INV_MOVE', '在庫量 調整中'], ['TANK_LO', '貯蔵タンク 低'], ['ROD_BLOCK', '引抜阻止'],
    ['SCS', '停止時冷却 運転'], ['RSS', '後備停止 作動'], ['TG_TRIP', 'GT トリップ'], ['SCRAM', 'スクラム'],
    ['IA_LO', '計装空気圧 低'], ['VLV_FAULT', '弁 固着'], ['STEP_OUT', '同期外れ'], ['SCS_REVFLOW', 'SCS 逆流'], ['VCS_CLOSED', 'VCS ダンパ 閉'], ['AMB_HI', '外気温度 高'], ['GRID_LOST', '外部電源 喪失'], ['DG_FAIL', 'ディーゼル 故障'], ['VE_DP', '排気HEPA 差圧高'], ['VE_RAD', '排気 放射線高']
  ];
  var HEAVY = { SCRAM: 1, RSS: 1, N_HI: 1, PERIOD: 1, FUEL_HI: 1, T_OUT_HI: 1, P_LO: 1, OVSP: 1 };
  var almEls = {}, lat = PPPut.latch('main'), testUntil = 0;   // 停止・待機の状態で始めた時に、もう出ている警報は確認済みから始める(点灯だけ。下の g.t < 2。2026-12-23 ユーザーの指示)
  ALARMS.forEach(function (a) { var d = document.createElement('div'); d.className = 'atile'; d.textContent = a[1]; $('alarms').appendChild(d); almEls[a[0]] = d; });
  $('almAck').onclick = function () { lat.ack(); window.buzzerSilenced = true; };
  $('buzOff').onclick = function () { window.buzzerSilenced = true; };
  $('almTest').onclick = function () { testUntil = Date.now() + 3000; };

  // ---------------- 操作
  var ACT = {
    rAuto: function (s) { s.setRodAuto(!s.rodAuto); }, rOn: function (s) { s.setRodAuto(true); }, rOff: function (s) { s.setRodAuto(false); },
   
    toDn: function (s) { s.setTOutSet(s.tOutSet - 10); }, toUp: function (s) { s.setTOutSet(s.tOutSet + 10); },
    ivA: function (s) { s.setInvAuto(!s.invAuto); }, ivDn: function (s) { s.setInv(s.invTarget - 0.05); }, ivUp: function (s) { s.setInv(s.invTarget + 0.05); },
    byA: function (s) { s.setBypassAuto(!s.bypassAuto); }, byDn: function (s) { s.setBypass(s.bypass - 0.05); }, byUp: function (s) { s.setBypass(s.bypass + 0.05); },
    fnDn: function (s) { s.fansStop(); }, fnUp: function (s) { s.fansStart(); },
    scsOn: function (s) { s.setScs(true); }, scsOff: function (s) { s.setScs(false); },
    tgReset: function (s) { s.tgReset(); }, tgTrip: function (s) { s.tgTrip('手動'); },
    sfcOn: function (s) { s.setSfc(true); }, sfcOff: function (s) { s.setSfc(false); },
    cbOn: function (s) { s.breaker(true); }, cbOff: function (s) { s.breaker(false); },
    ldDn: function (s) { s.setLoad(s.loadSet - 10); }, ldUp: function (s) { s.setLoad(s.loadSet + 10); },
    lr: function (s, b) { s.setLoadRate(+b.dataset.v); document.querySelectorAll('[data-a="lr"]').forEach(function (x) { x.classList.toggle('on', x === b); }); },
    scRst: function (s) { s.resetScram(); }, rss: function (s) { s.rssTrip('手動'); }
  };
  window.gthtrAct = ACT;
  // 制御棒: 押している間だけ動く(js/rodhold.js)
  [['riIn', 'ri-in', 0, 1], ['riOut', 'ri-out', 0, -1], ['roIn', 'ro-in', 1, 1], ['roOut', 'ro-out', 1, -1]].forEach(function (r) {
    PPRodHold.add('[data-a="' + r[0] + '"],[data-bact="' + r[1] + '"]', function () { sim.rodMove(r[2], r[3]); }, function () { sim.rodStop(r[2]); });
  });
  document.addEventListener('click', function (ev) { var b = ev.target.closest('[data-a]'); if (b && ACT[b.dataset.a]) ACT[b.dataset.a](sim, b); });
  var azOpen = false, azCover = PPCover($('azGuard'), function () { azOpen = !azOpen; azCover.set(azOpen); $('azBtn').disabled = !azOpen; }); azCover.set(false); $('azBtn').disabled = true;
  $('azBtn').onclick = function () { sim.scramTrip('手動'); };

  // マルチプレイ (js/mp-plant.js) が、ホストの画面の変数をそろえるための出し入れ
  window.gthtrMp = {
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
    b.onclick = function () { icId = b.dataset.ic; sim = E.createSimulator(icId); hist = []; simT = 0; lat.reset(); window.buzzerSilenced = false; window.gthtrReset && window.gthtrReset(); document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  Array.prototype.forEach.call(document.querySelectorAll('.rateBtn'), function (b) {
    b.onclick = function () { rate = +b.dataset.r; document.querySelectorAll('.rateBtn').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });
  var VIEWS = ['main', 'nis', 'pri', 'tb', 'rec', 'sys'];
  Array.prototype.forEach.call(document.querySelectorAll('#tabs .tabbtn'), function (b) {
    b.onclick = function () {
      document.querySelectorAll('#tabs .tabbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
      VIEWS.forEach(function (v) { $(v + 'Tab').style.display = v === b.dataset.view ? '' : 'none'; });
      if (window.PPBoard4 && PPBoard4.on()) PPBoard4.show(b.dataset.view);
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
    // 色か棒の位置が変わった時だけ描き直す
    if (PPPut.same(cm, [cols.map(function (c) { if (c.kind !== 'fuel') return ''; var p = (1.1 - 0.25 * Math.abs(c.d - 5) / 1.5) * g.powerFrac; return p > 0.95 ? 4 : p > 0.75 ? 3 : p > 0.4 ? 2 : p > 0.05 ? 1 : 0; }).join(''), g.rodIn.toFixed(3), g.rodOut.toFixed(3)])) return;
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
    if (window.PPMimic && PPMimic.trend && !document.body.classList.contains("sim-mobile")) return PPMimic.trend(rc, hist, [{ label: "中性子出力", color: "#c22e1f", lo: 0, hi: 120, unit: "%", get: function (p) { return p.n; } }, { label: "出口温度", color: "#2456a8", lo: 100, hi: 950, unit: "℃", get: function (p) { return p.t; } }, { label: "電気出力", color: "#2e7d32", lo: 0, hi: 300, unit: "MW", get: function (p) { return p.e; } }], 600, "at");
    var rh = rc.clientHeight, rw = rc.clientWidth; if (rh > 20 && (rc.height !== rh || rc.width !== rw)) { rc.height = rh; rc.width = rw; }
    if (PPPut.same(rc, [hist.length, hist[hist.length - 1], hist[0]])) return;
    var w = rc.width, h = rc.height; rx.fillStyle = '#ddd6bd'; rx.fillRect(0, 0, w, h); rx.strokeStyle = '#b9b29a'; rx.lineWidth = 1;
    for (var k = 1; k < 5; k++) { rx.beginPath(); rx.moveTo(0, h * k / 5); rx.lineTo(w, h * k / 5); rx.stroke(); }
    [['#c22e1f', function (p) { return p.n / 120; }], ['#2456a8', function (p) { return (p.t - 100) / 850; }], ['#2e7d32', function (p) { return p.e / 300; }]].forEach(function (pen) {
      rx.strokeStyle = pen[0]; rx.lineWidth = 1.5; rx.beginPath();
      hist.forEach(function (p, i) { var x = w - (hist.length - 1 - i) * (w / 300), y = h - Math.max(0, Math.min(1, pen[1](p))) * h; i ? rx.lineTo(x, y) : rx.moveTo(x, y); }); rx.stroke();
    });
  }

  function render() {
    var g = sim.getState();
    PPPut.T($('hMWe'), fmt(g.elecMW)); PPPut.T($('hMWt'), fmt(g.thermalMW)); PPPut.T($('hTo'), fmt(g.tCoreOut)); PPPut.T($('hClock'), hms(simT));
    PPPut.T($('tabStat'), 'He ' + fmt(g.tCoreIn) + '/' + fmt(g.tCoreOut) + ' ℃ ' + fmt(g.p, 2) + ' MPa  在庫 ' + fmt(g.inv * 100) + '%  ' + fmt(g.rpm) + ' rpm');
    PPPut.T($('wPow'), fmt(g.powerFrac * 100, g.powerFrac < 0.01 ? 5 : 1));
    PPPut.T($('wPer'), Math.abs(g.period) >= 999 ? '∞' : fmt(g.period, 0));
    PPPut.T($('wRho'), fmt(g.rhoPcm.total, 1)); PPPut.T($('wTg'), fmt(g.tGraph));
    PPPut.S($('barIn'), 'left', PPPut.P((g.rodIn * 100))); PPPut.S($('barOut'), 'left', PPPut.P((g.rodOut * 100))); PPPut.T($('barOutV'), Math.round(g.rodOut * 100));
    PPPut.S($('barRss'), 'left', PPPut.P((g.rss * 100))); PPPut.T($('barRssV'), Math.round(g.rss * 100)); PPPut.S($('barXe'), 'left', PPPut.P(Math.min(100, g.xeRel / 2.5 * 100)));
    STRIPS.forEach(function (s, i) { var v = s[5](g); PPPut.S(stripEls[i].ptr, 'left', PPPut.P(Math.max(0, Math.min(100, (v - s[3]) / (s[4] - s[3]) * 100)))); PPPut.T(stripEls[i].val, fmt(v, s[7])); });
    var test = Date.now() < testUntil;
    for (var k in almEls) { var on = lat.step(k, g.alarms[k] ? 1 : 0, icId !== 'rated' && g.t < 2) || test; var e = almEls[k], ac = 'atile' + (on ? (HEAVY[k] ? ' r' : ' y') + (lat.blink(k) && !test ? ' blink' : '') : ''); if (e.className !== ac) e.className = ac; }   // 点滅は CSS (panel-std.css)。印は消さない
    if (lat.fresh()) window.buzzerSilenced = false; $('buzOff').classList.toggle('on', !!window.buzzerSilenced);
    $('bRAuto').classList.toggle('on', g.rodAuto);
    PPPut.T($('wToSet'), fmt(g.tOutSet));
    PPPut.T($('wInv'), fmt(g.inv * 100));
    PPPut.T($('wBy'), fmt(g.bypass * 100));
    $('bRMan').classList.toggle('on', !g.rodAuto);
    $('sfcOn').classList.toggle('on', g.sfc); $('sfcOff').classList.toggle('on', !g.sfc); $('cbOn').classList.toggle('on', g.brk); $('cbOff').classList.toggle('on', !g.brk);
    $('scsOn').classList.toggle('on', g.scs); $('scsOff').classList.toggle('on', !g.scs);
    PPPut.T($('wFan'), g.precoolFans); $('fnUp').classList.toggle('on', g.precoolFans > 0 || g.fanWait.indexOf(true) >= 0); $('fnDn').classList.toggle('on', !g.precoolFans && g.fanWait.indexOf(true) < 0); PPPut.C($('scsLamp'), 'lamp ' + (g.scs ? 'r' : 'g'));
    PPRodHold.lamp('riM', g.rodIn, '[data-a="riIn"]', '[data-a="riOut"]'); PPRodHold.lamp('roM', g.rodOut, '[data-a="roIn"]', '[data-a="roOut"]');
    // トリップ・停止の押ボタンは、作動している間 光る(2026-12-28 ユーザーの指摘「GTトリップボタンが光らない」)
    $('tgTrip').classList.toggle('on', !!g.tgTripped); $('azBtn').classList.toggle('on', !!g.scram); if ($('rssBtn')) $('rssBtn').classList.toggle('on', !!g.rssTripped);
    PPPut.C($('tgLamp'), 'lamp ' + (g.tgTripped ? 'g' : 'r')); PPPut.C($('sfcLamp'), 'lamp ' + (g.sfc ? 'r' : 'g')); PPPut.C($('cbLamp'), 'lamp ' + (g.brk ? 'r' : 'g'));
    PPPut.H($('wRpm'), fmt(g.rpm) + ' <small>rpm</small>'); PPPut.T($('wLd'), fmt(g.loadSet));
    PPPut.T($('wPN'), fmt(g.p, 2)); PPPut.T($('wWN'), fmt(g.flow)); PPPut.T($('wTankN'), fmt(g.tank / 1.5 * 100));
    PPPut.T($('wVcsN'), fmt(g.vcsMW || 0, 2));
    if ($('wRIn') !== DUM) PPPut.T($('wRIn'), fmt(g.rodIn * 100));
    if ($('wXeG') !== DUM) PPPut.T($('wXeG'), fmt(g.xeRel, 2));
    PPPut.H($('evlog'), g.events.slice(-14).reverse().map(function (ev) { return hms(ev.t) + ' ' + ev.msg; }).join('<br>'));
    if (PPBoard4.seen('mainTab')) { drawCore(g); drawRec(); }
  }
  var acc = 0, last = performance.now();
  function loop(now) {
    var dt = Math.min(0.5, (now - last) / 1000); last = now;
    if (rate > 0) { for (var k = Math.max(1, Math.ceil(rate / 20)), i = 0; i < k; i++) sim.step(dt / k, rate); /* ×100 は 1 こまを 5 つに分け、刻みを ×20 と同じにする */ simT = sim.t; acc += dt * rate; if (acc >= 2) { acc = 0; var g = sim.getState(); hist.push({ at: g.t, n: g.powerFrac * 100, t: g.tCoreOut, e: g.elecMW }); if (hist.length > 300) hist.shift(); } }
    if (PPPut.due(now)) render(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

/* ---------------- 他の画面 */
window.gthtrReset = function () {};
/* 系統盤の絵は js/np-sysdiag.js */
(function () { var q = new URLSearchParams(location.search).get('ic'); if (!q) return; document.querySelectorAll('.icbtn').forEach(function (x) { x.classList.toggle('on', x.dataset.ic === q); }); })();

/* 調節計 (PPSMA) */
(function () {
  if (!window.PPSMA) return;
  PPSMA.sim(function () { return window.gthtrSim && window.gthtrSim(); });
  PPPut.blockSound(window.gthtrSim);
  PPSMA.opt({ dig: 'dwin num' });
  PPSMA.add({ id: 'g10to', kind: 'sp', name: '炉出口温度 設定', tag: '13-12', lo: 400, hi: 860, labels: [400, 630, 860], unit: '℃', dec: 0, cells: 4,
    sp: function (s) { return s.tOutSet; }, pv: function (s) { return s.getState().tCoreOut; },
    dn: function (s) { s.setTOutSet(s.tOutSet - 5); }, up: function (s) { s.setTOutSet(s.tOutSet + 5); } });
  PPSMA.add({ id: 'g10iv', name: 'インベントリ', tag: '22-02', auto: true, stroke: 20, ramp: 60,
    get: function (s) { return s.invTarget; }, act: function (s) { return s.inv; }, demand: function (s) { return s.invTarget; }, set: function (s, v) { s.setInv(v); },
    isAuto: function (s) { return s.invAuto; }, setAuto: function (s, on) { if (on) s.setInvAuto(true); else s.setInv(s.invTarget); } });
  PPSMA.add({ id: 'g10by', name: 'バイパス弁', tag: '22-22', auto: true, stroke: 8, ramp: 20,
    get: function (s) { return s.bypass; }, act: function (s) { return s.byF == null ? s.bypass : s.byF; }, set: function (s, v) { s.setBypass(v); },
    isAuto: function (s) { return s.bypassAuto; }, setAuto: function (s, on) { if (on) s.setBypassAuto(true); else s.setBypass(s.bypass); } });
  PPSMA.add({ id: 'g10ld', kind: 'sp', name: '負荷設定', tag: '51-21', lo: 0, hi: 300, labels: [0, 150, 300], unit: 'MW', dec: 0, cells: 4,
    sp: function (s) { return s.loadSet; }, pv: function (s) { return s.getState().elecMW; },
    dn: function (s) { s.setLoad(s.loadSet - 5); }, up: function (s) { s.setLoad(s.loadSet + 5); } });
  PPSMA.add({ id: 'g10lr', kind: 'sp', name: '負荷変化率', tag: '51-22', lo: 0, hi: 10, labels: [0, 5, 10], unit: 'MW/s', dec: 1, cells: 4,
    sp: function (s) { return s.loadRate; }, pv: function (s) { return s.loadRate; },
    dn: function (s) { s.setLoadRate(s.loadRate - 0.5); }, up: function (s) { s.setLoadRate(s.loadRate + 0.5); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { PPSMA.scan(document); }); else PPSMA.scan(document);
})();
