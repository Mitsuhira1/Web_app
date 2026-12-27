/*
 * power-sim / 3号機 BWR-5 Mark-II 8タブ拡張 UI ドライバ (見本用)
 * 1号機・2号機と完全同一の描画品質:
 *  - 多軸目盛付き記録紙 (drawTrend)
 *  - GE BWR-5 出力・流量運転領域マップ (100/80/60/40% ロードライン・MELLLA+振動除外領域・APRM流量バイアス)
 *  - 1/M 臨界接近曲線 / タービン+MSR+SJAE模式板 (BwrTurbMimic) / 発電機丸計器・同期検定器
 *  - 全号機共通 現場報告 (61-01 固定12行 + 61-11 2段構造機器窓3×4)
 *  - PPCtl (25個超ロータリー切替・カバー付TG停止・ピストル遮断器) 自動構築
 */
(function (global) {
  'use strict';

  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var NF = {};
  function fmt(n, d) {
    d = d || 0;
    var f = Math.pow(10, d), v = Math.round(Number(n) * f) / f;
    if (v === 0) v = 0;
    var nf = NF[d] || (NF[d] = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
    return nf.format(v);
  }
  function sgn(n, d) {
    d = d || 0;
    var f = Math.pow(10, d), r = Math.round(Number(n) * f) / f;
    if (r === 0) return fmt(0, d);
    return (r > 0 ? '+' : '−') + fmt(Math.abs(r), d);
  }
  function fmtClock(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }
  function setTxt(el, v) { if (el && el._last !== v) { el._last = v; el.textContent = v; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  var TREND_SPAN = 1200;
  var hist = [], lastHistT = -99; (window.PPRecs=window.PPRecs||{}).aux=function(){return hist};   // マルチで記録を全員でそろえる(js/multiplayer.js の recTick)
  var pfTrail = [], lastPfT = -99;
  var selRep = null, selEq = null;
  var repRows = null, repWins = {};
  var noticeTimer = null, built = false, lastBs = null;

  var AUX_TRENDS = [
    { k: 'aprm',  label: 'APRM出力',   color: '#b8321f', get: function (p) { return p.aprm; },  lo: 0,    hi: 120,  dec: 0, unit: '%' },
    { k: 'mw',    label: '電気出力',   color: '#8a5a14', get: function (p) { return p.mw; },    lo: 0,    hi: 1300, dec: 0, unit: 'MW' },
    { k: 'rpvP',  label: '原子炉圧力', color: '#27407e', get: function (p) { return p.rpvP; },  lo: 0,    hi: 9,    dec: 1, unit: 'MPa' },
    { k: 'rpvL',  label: '原子炉水位', color: '#2d7a36', get: function (p) { return p.rpvL; },  lo: -1200, hi: 1200, dec: 0, unit: 'mm' },
    { k: 'flow',  label: '炉心流量',   color: '#6a3d9a', get: function (p) { return p.flow; },  lo: 0,    hi: 120,  dec: 0, unit: '%' },
    { k: 'mcpr',  label: 'MCPR',       color: '#1b7a7a', get: function (p) { return p.mcpr; },  lo: 0.8,  hi: 3.2,  dec: 1, unit: '' },
    { k: 'spT',   label: 'S/P水温',    color: '#c46a10', get: function (p) { return p.spT; },   lo: 0,    hi: 100,  dec: 0, unit: '℃' },
    { k: 'dwP',   label: 'DW圧力',     color: '#4a5568', get: function (p) { return p.dwP; },   lo: 80,   hi: 320,  dec: 0, unit: 'kPa' },
    { k: 'ogH2',  label: 'OG H2',      color: '#b8255f', get: function (p) { return p.ogH2; },  lo: 0,    hi: 6,    dec: 1, unit: '%' },
    { k: 'rpm',   label: '回転数',     color: '#7a4b1e', get: function (p) { return p.rpm; },   lo: 0,    hi: 2400, dec: 0, unit: 'rpm' },
    { k: 'vac',   label: '復水器真空', color: '#1b6d85', get: function (p) { return p.vac; },   lo: 0,    hi: 100,  dec: 0, unit: 'kPa' },
    { k: 'rxCnd', label: '炉水導電率', color: '#1e6b52', get: function (p) { return p.rxCnd; }, lo: 0,    hi: 2,    dec: 1, unit: 'µS' },
    { k: 'silica', label: '炉水シリカ', color: '#0f5c8a', get: function (p) { return p.silica; }, lo: 0, hi: 600, dec: 0, unit: 'ppb' },
    { k: 'rwHxT', label: 'RWCU 出口温', color: '#9a3412', get: function (p) { return p.rwHxT; }, lo: 0, hi: 100, dec: 0, unit: '℃' },
    { k: 'crdP', label: 'CRD 圧力', color: '#5b7f1a', get: function (p) { return p.crdP; }, lo: 0, hi: 12, dec: 0, unit: 'MPa' },
    { k: 'hw', label: 'ホットウェル', color: '#a86b00', get: function (p) { return p.hw; }, lo: -400, hi: 400, dec: 0, unit: 'mm' },
    { k: 'feedTph', label: '給水流量', color: '#7b5ea7', get: function (p) { return p.feedTph; }, lo: 0, hi: 7000, dec: 0, unit: 't/h' },
    { k: 'secCond', label: '復水導電率', color: '#3a6ea5', get: function (p) { return p.secCond; }, lo: 0, hi: 2, dec: 1, unit: 'µS' },
    { k: 'rcwT', label: 'RCW 温度', color: '#2f855a', get: function (p) { return p.rcwT; }, lo: 0, hi: 80, dec: 0, unit: '℃' },
    { k: 'pcvO2', label: 'PCV O₂', color: '#8b1e3f', get: function (p) { return p.pcvO2; }, lo: 0, hi: 25, dec: 0, unit: '%' }
  ];
  var auxTrendOn = { aprm: true, rpvP: true, flow: true, spT: true };

  function showNotice(msg) {
    if (!document.body.classList.contains('sim-mobile')) return;   // 盤の上に浮き出る文は出さない(スマホだけ今までどおり)
    var el = $('#bopNotice');
    if (!el || !msg) return;
    el.textContent = msg;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, 5500);
  }

  function trendLabel(v, dec) {
    var a = Math.abs(v);
    var t = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(dec || 0);
    return (v < 0 ? '−' : '') + t;
  }
  function drawTrend(cv, series) {
    if (window.PPMimic && PPMimic.trend && !document.body.classList.contains("sim-mobile")) return PPMimic.trend(cv, hist, series, TREND_SPAN);
    if (!cv || !series || !series.length) return;
    var cw = cv.clientWidth, ch = cv.clientHeight;
    if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    if (PPPut.sameTrend(cv, hist, series)) return;   // 記録が増えた時・大きさや言葉が変わった時だけ描き直す(軽量化)
    ctx.clearRect(0, 0, W, H);
    var FONT = "'Power Panel Meiban','Power Panel Maru',sans-serif";
    var fs = 10 * k;
    ctx.font = fs + 'px ' + FONT;
    var S = series.map(function (se) {
      return { se: se, lo: se.lo != null ? se.lo : 0, hi: se.hi != null ? se.hi : 100, dec: se.dec || 0 };
    });
    var five = ch >= 145, fr = five ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
    S.forEach(function (q) {
      var w = ctx.measureText(q.se.unit || '').width;
      fr.forEach(function (f) { w = Math.max(w, ctx.measureText(trendLabel(q.lo + (q.hi - q.lo) * f, q.dec)).width); });
      q.w = w + 6 * k;
    });
    var top = 14 * k, bot = 14 * k, x0 = 4 * k, x1 = W - 9 * k;
    S.forEach(function (q) { x0 += q.w; });
    if (x1 - x0 < 60 * k) x0 = Math.max(20 * k, x1 - 60 * k);
    var y0 = top, y1 = H - bot;

    ctx.fillStyle = '#f1ecd9';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (var i = 0; i <= 10; i++) {
      var y = Math.round(y1 - (y1 - y0) * i / 10) + 0.5;
      ctx.strokeStyle = i % 5 === 0 ? '#a8997a' : '#d3c8aa';
      ctx.lineWidth = i % 5 === 0 ? 1.5 : 0.8;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.fillStyle = '#2a2b27';
    for (var m = 0; m <= TREND_SPAN / 60; m++) {
      var x = Math.round(x1 - (x1 - x0) * m * 60 / TREND_SPAN) + 0.5, maj = m % 5 === 0;
      ctx.strokeStyle = maj ? '#a8997a' : '#dcd2b6';
      ctx.lineWidth = maj ? 1.5 : 0.8;
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
      if (maj) ctx.fillText(m === 0 ? '0' : '−' + m, x, H - 3 * k);
    }
    ctx.textAlign = 'left'; ctx.fillText('分', 4 * k, H - 3 * k);
    ctx.strokeStyle = '#5d574a'; ctx.lineWidth = k; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);

    var xs = 4 * k;
    S.forEach(function (q) {
      var xr = xs + q.w - 3 * k;
      ctx.fillStyle = q.se.color; ctx.textAlign = 'right';
      ctx.font = 'bold ' + fs + 'px ' + FONT; ctx.fillText(q.se.unit || '', xr, top - 4 * k);
      ctx.font = fs + 'px ' + FONT;
      fr.forEach(function (f) {
        var yy = y1 - (y1 - y0) * f;
        ctx.textBaseline = f === 1 ? 'top' : (f === 0 ? 'alphabetic' : 'middle');
        ctx.fillText(trendLabel(q.lo + (q.hi - q.lo) * f, q.dec), xr, f === 1 ? yy + k : (f === 0 ? yy - k : yy));
      });
      ctx.textBaseline = 'alphabetic';
      ctx.fillRect(xs, top - 2 * k, q.w - 4 * k, 1.4 * k);
      xs += q.w;
    });
    if (hist.length < 1) return;

    var t1 = hist[hist.length - 1].t, t0 = t1 - TREND_SPAN;
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
    S.forEach(function (q) {
      ctx.strokeStyle = q.se.color; ctx.lineWidth = 1.4 * k; ctx.lineJoin = 'round';
      ctx.beginPath(); var on = false;
      hist.forEach(function (p) {
        if (p.t < t0) return;
        var v = q.se.get(p);
        if (v == null || !isFinite(v)) { on = false; return; }
        var xx = x1 - (t1 - p.t) / TREND_SPAN * (x1 - x0);
        var yy = y1 - clamp((v - q.lo) / (q.hi - q.lo), -0.02, 1.02) * (y1 - y0);
        if (!on) { ctx.moveTo(xx, yy); on = true; } else ctx.lineTo(xx, yy);
      });
      ctx.stroke();
    });
    ctx.restore();

    S.forEach(function (q) {
      var lv = q.se.get(hist[hist.length - 1]);
      if (lv == null || !isFinite(lv)) return;
      var yy = y1 - clamp((lv - q.lo) / (q.hi - q.lo), 0, 1) * (y1 - y0);
      ctx.fillStyle = q.se.color;
      ctx.beginPath(); ctx.moveTo(x1 + 0.5 * k, yy); ctx.lineTo(x1 + 7 * k, yy - 4 * k); ctx.lineTo(x1 + 7 * k, yy + 4 * k); ctx.closePath(); ctx.fill();
    });
  }

  // ---- GE BWR-5 出力・流量 運転領域マップ ----
  function drawPowerFlowMap(bs) {
    var cv = $('#pfMapChart'); if (!cv) return;
    var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f1ecd9'; ctx.fillRect(0, 0, W, H);
    var pl = 36 * k, pr = 12 * k, pt = 12 * k, pb = 22 * k;
    var pw = W - pl - pr, ph = H - pt - pb;
    var xOf = function (w) { return pl + clamp(w, 0, 115) / 115 * pw; };
    var yOf = function (p) { return pt + (1 - clamp(p, 0, 120) / 120) * ph; };

    ctx.font = (9.5 * k) + "px 'Power Panel Meiban','Power Panel Maru',monospace";
    ctx.fillStyle = '#2a2b27';
    [0, 20, 40, 60, 80, 100].forEach(function (v) {
      var x = xOf(v);
      ctx.strokeStyle = v === 100 ? '#8a7f63' : '#d2c7a9'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, pt); ctx.lineTo(x, pt + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(v + '%', x, H - 6 * k);
    });
    [0, 25, 50, 75, 100, 120].forEach(function (p) {
      var y = yOf(p);
      ctx.strokeStyle = p === 100 ? '#8a7f63' : '#d2c7a9'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(pl + pw, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(p + '%', pl - 4 * k, y + 3 * k);
    });

    // 許容運転領域 (自然循環〜100%ロードライン〜105%流量)
    ctx.beginPath();
    ctx.moveTo(xOf(28), yOf(0)); ctx.lineTo(xOf(32), yOf(45));
    ctx.lineTo(xOf(42), yOf(45)); ctx.lineTo(xOf(42), yOf(61));
    ctx.lineTo(xOf(100), yOf(100)); ctx.lineTo(xOf(105), yOf(100));
    ctx.lineTo(xOf(105), yOf(0)); ctx.closePath();
    ctx.fillStyle = 'rgba(72, 130, 62, 0.16)'; ctx.fill();
    ctx.strokeStyle = '#3c6e35'; ctx.lineWidth = 1.5 * k; ctx.stroke();

    // MELLLA+ 熱水力不安定 (振動) 除外領域 (W < 42%, P > 45%)
    ctx.beginPath();
    ctx.moveTo(xOf(24), yOf(45)); ctx.lineTo(xOf(42), yOf(45));
    ctx.lineTo(xOf(42), yOf(82)); ctx.lineTo(xOf(24), yOf(70)); ctx.closePath();
    ctx.fillStyle = 'rgba(184, 50, 31, 0.24)'; ctx.fill();
    ctx.strokeStyle = '#b8321f'; ctx.lineWidth = 1.4 * k; ctx.stroke();
    ctx.fillStyle = '#8f1812'; ctx.textAlign = 'center';
    ctx.fillText('振動除外', xOf(33), yOf(60));

    // 100 / 80 / 60 / 40% ロードライン
    [40, 60, 80, 100].forEach(function (rl) {
      ctx.strokeStyle = rl === 100 ? '#2456a8' : 'rgba(36, 86, 168, 0.45)';
      ctx.lineWidth = (rl === 100 ? 1.4 : 0.9) * k;
      ctx.setLineDash(rl === 100 ? [] : [3 * k, 3 * k]);
      ctx.beginPath();
      for (var w = 28; w <= 105; w += 5) {
        var p = rl * (0.32 + 0.68 * w / 100);
        if (w === 28) ctx.moveTo(xOf(w), yOf(p)); else ctx.lineTo(xOf(w), yOf(p));
      }
      ctx.stroke(); ctx.setLineDash([]);
    });

    // APRM 流量バイアス スクラム線 (0.66*W + 54, 上限 118%)
    ctx.strokeStyle = '#b8321f'; ctx.lineWidth = 1.3 * k; ctx.setLineDash([5 * k, 3 * k]);
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(54)); ctx.lineTo(xOf(97), yOf(118)); ctx.lineTo(xOf(115), yOf(118));
    ctx.stroke(); ctx.setLineDash([]);

    // 軌跡
    if (pfTrail.length > 1) {
      ctx.strokeStyle = 'rgba(184, 50, 31, 0.72)'; ctx.lineWidth = 1.3 * k;
      ctx.beginPath();
      pfTrail.forEach(function (pt0, idx) {
        var xx = xOf(pt0.w), yy = yOf(pt0.p);
        idx ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      });
      ctx.stroke();
    }
    var wNow = clamp(bs.core.flowFrac * 100, 0, 115);
    var pNow = clamp(bs.core.thermalFrac * 100, 0, 120);
    ctx.fillStyle = bs.coreMap.inExclusionZone ? '#d42a1e' : '#141614';
    ctx.beginPath(); ctx.arc(xOf(wNow), yOf(pNow), 4.2 * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4 * k; ctx.stroke();
    ctx.strokeStyle = '#5d574a'; ctx.lineWidth = k; ctx.strokeRect(pl, pt, pw, ph);
  }

  // ---- 1/M 臨界接近曲線 (横軸: 制御棒引抜 %, 右ほど臨界接近) ----
  function drawInvMChart(bs) {
    var cv = $('#invMC'); if (!cv) return;
    var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f1ecd9'; ctx.fillRect(0, 0, W, H);
    var pl = 34 * k, pr = 10 * k, pt = 10 * k, pb = 18 * k;
    var pw = W - pl - pr, ph = H - pt - pb;
    var xOf = function (x) { return pl + clamp(x, 0, 100) / 100 * pw; };
    var yOf = function (y) { return pt + (1 - clamp(y, 0, 1.2) / 1.2) * ph; };

    ctx.font = (9 * k) + "px 'Power Panel Meiban','Power Panel Maru',monospace";
    ctx.fillStyle = '#2a2b27';
    [0, 25, 50, 75, 100].forEach(function (v) {
      var x = xOf(v);
      ctx.strokeStyle = '#c8be9f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, pt); ctx.lineTo(x, pt + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(v + '%', x, H - 4 * k);
    });
    [0, 0.5, 1.0].forEach(function (v) {
      var y = yOf(v);
      ctx.strokeStyle = v === 0 ? '#6e6650' : '#c8be9f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(pl + pw, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(v.toFixed(1), pl - 4 * k, y + 3 * k);
    });
    var pts = bs.nis.invMPoints || [];
    if (pts.length >= 2) {
      ctx.strokeStyle = '#b8321f'; ctx.lineWidth = 1.5 * k;
      ctx.beginPath();
      pts.forEach(function (pt0, i) {
        var xx = xOf(pt0.x), yy = yOf(pt0.invM);
        i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      });
      ctx.stroke();
    }
    pts.forEach(function (pt0) {
      ctx.fillStyle = '#b8321f';
      ctx.beginPath(); ctx.arc(xOf(pt0.x), yOf(pt0.invM), 3 * k, 0, Math.PI * 2); ctx.fill();
    });
    ctx.strokeStyle = '#5d574a'; ctx.lineWidth = k; ctx.strokeRect(pl, pt, pw, ph);
  }

  var SAVE_KEY = 'pps_bwr_slot_';
  function refreshSaveSlots() {
    var box = $('#saveSlots'); if (!box) return;
    box.innerHTML = '';
    for (var i = 0; i < 5; i++) {
      var raw = null;
      try { raw = localStorage.getItem(SAVE_KEY + i); } catch (e) {}
      var meta = '空き';
      if (raw) { try { var o = JSON.parse(raw); meta = o.meta || '保存済'; } catch (e) { meta = '読込不可 (壊れた保存)'; } }
      var div = document.createElement('div');
      div.className = 'saveslot';
      div.innerHTML = '<span class="sn">枠 ' + (i + 1) + '</span><span class="st">' + meta + '</span>'
        + '<div class="sbtns"><button class="nosq" data-save="' + i + '">保存</button><button class="nosq" data-load="' + i + '"' + (raw ? '' : ' disabled') + '>読込</button></div>';
      box.appendChild(div);
    }
  }

  function buildOnce() {
    if (built) return;
    built = true;
    var B = global.BwrBOP;

    // 1. インターロック盤 (65-01: 12連ロータリー切替)
    var ig = $('#ilkGrid');
    if (ig && B && B.BYP_DEF) {
      ig.innerHTML = B.BYP_DEF.map(function (d) {
        return '<div><span class="pps-npl">' + d.ja + '<small>' + d.sub + '</small></span>'
          + '<span class="brow b2"><button data-bact="byp-' + d.k + '-off" data-bo="byp_' + d.k + '_off">使用</button>'
          + '<button data-bact="byp-' + d.k + '-on" data-bo="byp_' + d.k + '_on">除外</button></span></div>';
      }).join('');
    }

    // 2. 全号機共通 現場報告 (61-01) & 修理・交換 (61-11)
    var rbd = $('#repBody');
    if (rbd) {
      var rh = '';
      for (var i = 0; i < 12; i++) {
        rh += '<div class="logrow"><span class="c-no">' + String(i + 1).padStart(2, '0') + '</span>'
          + '<span class="c-tm"></span><span class="c-eq"></span>'
          + '<span class="c-st"><span class="stx"></span><span class="rem"></span></span>'
          + '<span class="c-se"><i class="stamp"></i></span></div>';
      }
      rbd.innerHTML = rh;
      repRows = $$('.logrow', rbd).map(function (row) {
        return { row: row, tm: row.querySelector('.c-tm'), eq: row.querySelector('.c-eq'), stx: row.querySelector('.stx'), rem: row.querySelector('.rem'), stamp: row.querySelector('.stamp') };
      });
      rbd.addEventListener('click', function (ev) {
        var tr = ev.target.closest && ev.target.closest('[data-rep]');
        if (!tr) return;
        selRep = +tr.dataset.rep; selEq = null;
        if (lastBs) renderMaintenance(lastBs);
      });
    }
    var rl = $('#repList');
    if (rl && B && B.REPAIR_LIST) {
      rl.innerHTML = B.REPAIR_LIST.map(function (id) {
        return '<div class="repunit" data-bact="rep-open-' + id + '" data-repeq="' + id + '">'
          + '<div class="repplate">' + (B.EQUIP[id] || id) + '</div>'
          + '<div class="repctrl"><span class="repwin"><span class="wl"><span class="wlt">正常</span><span class="wt"></span></span></span></div></div>';
      }).join('');
      repWins = {};
      $$('.repunit', rl).forEach(function (u, idx) {
        repWins[B.REPAIR_LIST[idx]] = { win: u.querySelector('.repwin'), wlt: u.querySelector('.wlt'), wt: u.querySelector('.wt') };
      });
    }

    // 3. 20ch 自由選択記録計
    var tp = $('#trendPick');
    if (tp) {
      tp.innerHTML = AUX_TRENDS.map(function (t) {
        return '<label><input type="checkbox" data-atrend="' + t.k + '"' + (auxTrendOn[t.k] ? ' checked' : '') + '><i style="background:' + t.color + '"></i>' + t.label + '</label>';
      }).join('');
      tp.addEventListener('change', function (e) {
        if (e.target && e.target.dataset && e.target.dataset.atrend) {
          auxTrendOn[e.target.dataset.atrend] = e.target.checked;
          if (lastBs) drawTrend($('#trendAuxC'), AUX_TRENDS.filter(function (x) { return auxTrendOn[x.k]; }));
        }
      });
    }

    // 4. 発電機丸計器 & 同期検定器 (54-01)
    if (global.PPDial) {
      if ($('#dGenHz')) PPDial.fill('dGenHz', { min: 56, max: 64, major: 2, minor: 4, unit: 'Hz', digits: 0 });
      if ($('#dGenKv')) PPDial.fill('dGenKv', { min: 0, max: 25, major: 5, minor: 5, unit: 'kV', digits: 0 });
      if ($('#dGenMW')) PPDial.fill('dGenMW', { min: 0, max: 1200, major: 300, minor: 5, unit: 'MW', digits: 0 });
      if ($('#syncSvg')) PPDial.syncFill('syncSvg', 'syncNeedle');
    }

    // 5. PPCtl 自動部品化 (ロータリー切替・カバー付TG停止・ピストル遮断器)
    if (global.PPCtl) {
      var A = function (a) { return '[data-bact="' + a + '"]'; };
      var sels = [
        [A('ctime-1'), A('ctime-10'), A('ctime-100')],
        { b: [A('mode-shutdown'), A('mode-refuel'), A('mode-startup'), A('mode-run')], span: 150, step: true },
        [A('hw-auto'), A('hw-man')],
        [A('lvl-1e'), A('lvl-3e')],
        [A('hold-600'), A('hold-1200'), A('hold-1800')],
        [A('rate-1'), A('rate-2'), A('rate-3')],
        { b: [A('rhr-mode-off'), A('rhr-mode-sdc'), A('rhr-mode-spc'), A('rhr-mode-spray'), A('rhr-mode-lpci')], span: 180 }
      ];
      if (B && B.BYP_DEF) {
        B.BYP_DEF.forEach(function (d) { sels.push([A('byp-' + d.k + '-off'), A('byp-' + d.k + '-on')]); });
      }
      sels.forEach(function (g) {
        var opt = {};
        if (!Array.isArray(g)) { opt = g; g = g.b; }
        var btns = g.map(function (s) { return $(s); }).filter(Boolean);
        if (btns.length >= 2) PPCtl.sel(btns, opt);
      });
      var tgT = $('#view-turb ' + A('tg-trip')), tgR = $('#view-turb ' + A('tg-reset'));
      if (tgT) PPCtl.guard(tgT, { label: 'TG 停止' });
      if (tgR) PPCtl.mate(tgR, { face: '復帰' });
      var bOff = $('#view-turb ' + A('brk-open')), bOn = $('#view-turb ' + A('brk-close'));
      if (bOff && bOn) PPCtl.pistol(bOff, bOn, { offLabel: '開放', onLabel: '投入', poll: true, isOn: function () { return !!(global.__bwrBop && global.__bwrBop._tb.state.brk); } });
    }

    // 6. 保存・読込モーダル & 巻き戻し
    refreshSaveSlots();
    var sm = $('#saveModal'), sb = $('#saveOpenBtn'), sc = $('#saveCloseBtn');
    if (sb && sm) sb.addEventListener('click', function () { refreshSaveSlots(); sm.classList.add('act'); });
    if (sc && sm) sc.addEventListener('click', function () { sm.classList.remove('act'); });
    if (sm) sm.addEventListener('click', function (e) { if (e.target === sm) sm.classList.remove('act'); });

    document.addEventListener('click', function (e) {
      var bop = global.__bwrBop; if (!bop) return;
      var sv = e.target.closest && e.target.closest('[data-save]');
      if (sv) {
        var slot = +sv.dataset.save, st = bop.getState();
        var payload = { meta: fmtClock(st.t) + ' ' + Math.round(st.core.electricMW) + 'MW', data: bop.serialize() };
        try { localStorage.setItem(SAVE_KEY + slot, JSON.stringify(payload)); } catch (err) {}
        refreshSaveSlots(); showNotice('枠 ' + (slot + 1) + ' へ保存しました'); return;
      }
      var ld = e.target.closest && e.target.closest('[data-load]');
      if (ld) {
        var lslot = +ld.dataset.load, raw = null;
        try { raw = localStorage.getItem(SAVE_KEY + lslot); } catch (err) {}
        if (!raw) { showNotice('枠 ' + (lslot + 1) + ' は空きです'); return; }
        var obj = null; try { obj = JSON.parse(raw); } catch (err) {}
        if (!obj || !PPBopCommon.checkSave(obj.data, bop.serialize())) { var stx = ld.parentNode.parentNode.querySelector('.st'); if (stx) stx.textContent = '読込不可 (壊れた保存)'; showNotice('枠 ' + (lslot + 1) + ' は壊れていて読み込めません'); return; }
        if (bop.restore(obj.data)) {
          hist = []; pfTrail = []; lastHistT = -99; lastPfT = -99;
          if (sm) sm.classList.remove('act');
          showNotice('枠 ' + (lslot + 1) + ' を読込完了');
          if (global.__bwrRenderNow) global.__bwrRenderNow();
        }
        return;
      }
      var ru = e.target.closest && e.target.closest('[data-repeq]');
      if (ru) {
        selEq = ru.dataset.repeq; selRep = -1;
        bop.act('rep-open-' + selEq);
        if (global.__bwrRenderNow) global.__bwrRenderNow();
        return;
      }
      var el = e.target.closest && e.target.closest('[data-bact]');
      if (!el || el.classList.contains('nogo')) return;
      var act = el.dataset.bact;
      if (act === 'ack-hist') { var ab = $('#ackBtn'); if (ab) ab.click(); return; }
      if (act === 'flow-auto') { bop.sim.setFlowAuto(true); if (global.__bwrRenderNow) global.__bwrRenderNow(); return; }
      if (act === 'flow-man')  { bop.sim.setFlowAuto(false); if (global.__bwrRenderNow) global.__bwrRenderNow(); return; }
      if (act === 'crd-start-1') { bop.sim.startCrdPump(0); if (global.__bwrRenderNow) global.__bwrRenderNow(); return; }
      if (act === 'crd-stop-1')  { bop.sim.stopCrdPump(0);  if (global.__bwrRenderNow) global.__bwrRenderNow(); return; }
      if (act === 'crd-start-2') { bop.sim.startCrdPump(1); if (global.__bwrRenderNow) global.__bwrRenderNow(); return; }
      if (act === 'crd-stop-2')  { bop.sim.stopCrdPump(1);  if (global.__bwrRenderNow) global.__bwrRenderNow(); return; }
      var res = bop.act(act);
      if (typeof res === 'string') { showNotice(res); if (!document.body.classList.contains('sim-mobile')) PPPut.blocked(bop, res); }
      if (global.__bwrRenderNow) global.__bwrRenderNow();
    });

    var rw = $('#btnRewind');
    if (rw) rw.addEventListener('click', function () {
      var bop = global.__bwrBop, sel = $('#rewSel');
      if (!bop || !sel || sel.value === '') return;
      var d = bop._hist.getSnapData(+sel.value);
      if (!d) return;
      if (bop.restore(d)) {
        hist = []; pfTrail = []; lastHistT = -99; lastPfT = -99;
        showNotice('自動記録時点へ巻き戻しました');
        if (global.__bwrRenderNow) global.__bwrRenderNow();
      }
    });
  }

  function renderMaintenance(bs) {
    var B = global.BwrBOP;
    var reps = bs.reports || [];
    setTxt($('#repCnt'), reps.length + '/12');
    var tgt = null;
    if (selRep != null && selRep >= 0) reps.forEach(function (r) { if (r.id === selRep) tgt = r; });
    if (!tgt && selEq) reps.forEach(function (r) { if (r.eq === selEq && !tgt) tgt = r; });
    if (!tgt) reps.forEach(function (r) { if (r.st === 'new' && !tgt) tgt = r; });
    setTxt($('#repTgtNo'), tgt ? '#' + String(tgt.id).padStart(2, '0') : '');
    setTxt($('#repTgtNm'), tgt ? (tgt.name + ' / ' + tgt.msg) : '未対応報告なし');
    var reqBtn = $('#repReq');
    if (reqBtn) {
      var canReq = !!(tgt && tgt.st === 'new');
      reqBtn.dataset.bact = tgt ? ('work-req-' + tgt.id) : 'work-req-0';
      reqBtn.classList.toggle('nogo', !canReq);
      reqBtn.setAttribute('aria-disabled', canReq ? 'false' : 'true');
    }
    if (repRows) {
      for (var i = 0; i < 12; i++) {
        var r = reps[i], rr = repRows[i];
        if (!r) {
          rr.row.className = 'logrow'; rr.row.removeAttribute('data-rep');
          setTxt(rr.tm, ''); setTxt(rr.eq, ''); setTxt(rr.stx, ''); setTxt(rr.rem, '');
          rr.stamp.className = 'stamp';
        } else {
          rr.row.className = 'logrow has st-' + r.st + (tgt && tgt.id === r.id ? ' sel' : '');
          rr.row.dataset.rep = String(r.id);
          setTxt(rr.tm, fmtClock(r.t)); setTxt(rr.eq, r.name); setTxt(rr.stx, r.msg);
          setTxt(rr.rem, r.st === 'fixing' ? (Math.ceil(r.left / 60) + 'm') : '');
          rr.stamp.className = 'stamp' + (r.st === 'fixing' ? ' wip' : (r.st === 'done' ? ' done' : ''));
        }
      }
    }
    if (B && B.REPAIR_LIST) {
      B.REPAIR_LIST.forEach(function (id) {
        var w = repWins[id]; if (!w) return;
        var fix = null;
        reps.forEach(function (r) { if (r.eq === id && r.st === 'fixing') fix = r; });
        var isBroken = !!bs.broken[id];
        w.win.className = 'repwin' + (fix ? ' fixing' : (isBroken ? ' fault' : ''));
        setTxt(w.wlt, fix ? '修理中' : (isBroken ? '故障' : '正常'));
        setTxt(w.wt, fix ? (' ' + Math.ceil(fix.left / 60) + 'm') : '');
      });
    }
  }

  function render(bs, activeView) {
    buildOnce();
    lastBs = bs;
    var fr = function (k, on) { var x = bs.fr && bs.fr[k]; return x == null ? (on ? 1 : 0) : x; };   // 途中の割合(js/drive.js)
    var st = bs.core, nis = bs.nis, cm = bs.coreMap, rw = bs.rwcu, tb = bs.tb, cd = bs.cond, og = bs.og, pcv = bs.pcv, rhr = bs.rhr, sf = bs.safe, sg = bs.sgts;

    if (hist.length === 0 || st.t - lastHistT >= 2) {
      lastHistT = st.t;
      hist.push({
        t: st.t,
        aprm: st.powerFrac * 100,
        mw: st.electricMW,
        rpvP: st.pressureMPa,
        rpvL: st.waterLevelM * 1000,
        flow: st.flowFrac * 100,
        mcpr: cm.mcpr,
        spT: pcv.spTempC,
        dwP: pcv.dwPressKPa,
        ogH2: og.h2Pct,
        rpm: tb.rpm,
        vac: cd.vac,
        rxCnd: rw.rxCond,
        silica: rw.silicaPpb,
        rwHxT: rw.hxOutTempC,
        crdP: 9.8 * fr('crd1', st.crdPumpOn && st.crdPumpOn[0]) + 9.8 * fr('crd2', st.crdPumpOn && st.crdPumpOn[1]) * (1 - fr('crd1', st.crdPumpOn && st.crdPumpOn[0])),
        hw: bs.hw.level,
        feedTph: st.feedFlowKgS * 3.6,
        secCond: bs.secCond,
        rcwT: sf.rcwTempC,
        pcvO2: pcv.o2Pct,
        nisSr: nis.srmInserted ? Math.log10(Math.max(nis.srm[0].cps, 1)) : null,
        nisIr: nis.irm[0].pctScale,
        nisAp: nis.aprm[0].pct
      });
      if (hist.length > 620) hist.shift();
    }
    if (pfTrail.length === 0 || st.t - lastPfT >= 8) {
      lastPfT = st.t;
      pfTrail.push({ w: st.flowFrac * 100, p: st.thermalFrac * 100 });
      if (pfTrail.length > 60) pfTrail.shift();
    }
    if (activeView === 'dia') return;

    var viewEl = $('#views');   // 1 つのタブに、いくつかの画面の欄が並ぶことがある(js/board4.js)
    if (!viewEl) return;

    var fpOn = st.feedPumpOn || [false, false, false];
    var fpN = fpOn.filter(Boolean).length;
    var feedTph = st.feedFlowKgS * 3.6;
    var rfF = [0, 1, 2].map(function (i) { return fr('rfp' + (i + 1), fpOn[i]); }), perRfp = feedTph / Math.max(rfF[0] + rfF[1] + rfF[2], 0.05);   // 分け前は回転に合わせる
    var rcSpd = st.recircLoopSpeed || [st.recircPumpSpeed, st.recircPumpSpeed];
    var rcFcv = st.fcvPos || [1, 1];
    var crdP = 9.8 * (1 - (1 - fr('crd1', st.crdPumpOn && st.crdPumpOn[0])) * (1 - fr('crd2', st.crdPumpOn && st.crdPumpOn[1])));
    var fcvPct = (st.feedValvePos != null ? st.feedValvePos : (st.feedValve != null ? st.feedValve : 0.94)) * 100;

    var V = {
      // NIS
      srm0: nis.srmInserted ? fmt(nis.srm[0].cps, nis.srm[0].cps < 100 ? 1 : 0) : 'OUT',
      srm1: nis.srmInserted ? fmt(nis.srm[1].cps, nis.srm[1].cps < 100 ? 1 : 0) : 'OUT',
      srm2: nis.srmInserted ? fmt(nis.srm[2].cps, nis.srm[2].cps < 100 ? 1 : 0) : 'OUT',
      srm3: nis.srmInserted ? fmt(nis.srm[3].cps, nis.srm[3].cps < 100 ? 1 : 0) : 'OUT',
      srmSur: (nis.srmInserted && bs.kin) ? sgn(bs.kin.surDpm, 2) : '----',
      irm0: fmt(nis.irm[0].pctScale, 1), irm1: fmt(nis.irm[1].pctScale, 1),
      irm2: fmt(nis.irm[2].pctScale, 1), irm3: fmt(nis.irm[3].pctScale, 1),
      irmRng: String(nis.irmRange),
      aprm0: fmt(nis.aprm[0].pct, 1), aprm1: fmt(nis.aprm[1].pct, 1),
      aprm2: fmt(nis.aprm[2].pct, 1), aprm3: fmt(nis.aprm[3].pct, 1),
      aprmClamp: fmt(nis.aprmFlowClampPct, 1), aprmBlkPt: fmt(nis.aprmRodBlockPct, 1),
      sdvLvl: fmt(nis.sdvLevelPct, 0),
      suRodPct: fmt((1 - st.rodInsertion) * 100, 1),
      suPred: nis.predRodStep != null ? fmt(nis.predRodStep, 0) : '----',
      suInvM: nis.invMPoints.length ? fmt(nis.invMPoints[nis.invMPoints.length - 1].invM, 3) : '-.---',
      suHoldT: (nis.hold && nis.hold.active) ? fmt(nis.hold.stableS, 0) : '--',
      // Core / Recirc / RWCU
      rcSpdA: fmt(rcSpd[0] * 100, 0), rcSpdB: fmt(rcSpd[1] * 100, 0),
      rcFcvA: fmt(rcFcv[0] * 100, 0), rcFcvB: fmt(rcFcv[1] * 100, 0),
      mcpr: fmt(cm.mcpr, 2), mlhgr: fmt(cm.mlhgrKwM, 1), rodLine: fmt(cm.rodLinePct, 0),
      voidPct: fmt(st.voidFrac * 100, 1), jetM: fmt(cm.jetMRatio, 2), jetDp: fmt(cm.jetDpKPa, 0),
      rxCond: fmt(rw.rxCond, 2), silica: fmt(rw.silicaPpb, 0), rwHxT: fmt(rw.hxOutTempC, 1),
      rwDem0: fmt(rw.demin[0].cap * 100, 0), rwDem1: fmt(rw.demin[1].cap * 100, 0),
      crdP: fmt(crdP, 1), coolT: fmt(st.coolantTempC, 1),
      // Feed / Cond
      cstA: fmt(bs.cst[0] * 100, 0), cstB: fmt(bs.cst[1] * 100, 0),
      hwL: fmt(bs.hw.level, 0), hwV: fmt(bs.hw.valve * 100, 0),
      cpF: fmt(bs.cpFlowTph, 0), cpN: String(bs.cp.filter(function (c) { return c.run; }).length),
      dwFlow: fmt(bs.dw.flow, 0), dwTank: fmt(bs.dw.tank * 100, 0), dwCap: fmt(bs.dw.cap * 100, 0), dwCond: fmt(bs.dw.cond, 2),
      pol0: fmt(bs.pol[0].cap * 100, 0), pol1: fmt(bs.pol[1].cap * 100, 0), secCond: fmt(bs.secCond, 2),
      rfpN: String(fpN), rfpA: fmt(rfF[0] * perRfp, 0), rfpB: fmt(rfF[1] * perRfp, 0), rfpC: fmt(rfF[2] * perRfp, 0),
      feedT: fmt(bs.feedTempC, 1), rpvLvl: sgn(st.waterLevelM * 1000, 0),
      feedTh: fmt(feedTph, 0), stmTh: fmt(st.steamFlowKgS * 3.6, 0), fcvPos: fmt(fcvPct, 0),
      // Turbine / Off-Gas
      lubeP: fmt(0.15 * fr('lube', tb.lube), 2), ehcP: fmt(11.0 * fr('ehc', tb.ehc), 1),
      auxP: fmt(1.20 * fr('auxst', tb.auxSt), 2), glP: fmt(0.03 * fr('gland', tb.gland) * fr('auxst', tb.auxSt), 2),
      tgRpm: fmt(tb.rpm, 0), msrT: fmt(bs.msr.tempC, 0), moist: fmt(bs.msr.moisturePct, 1),
      vib: fmt(tb.vib, 1), dexp: sgn(tb.dexp, 1), brgT: fmt(tb.bearingT, 0), metT: fmt(tb.metalT, 0),
      tbRpm: fmt(tb.rpm, 0), tbRef: fmt(tb.rpmRef, 0), gridHz: fmt(bs.gridHz || 60, 2), h2P: fmt(tb.h2PressMPa, 2),
      vac: fmt(cd.vac, 1),
      cw1f: fmt(56 * fr('cw1', cd.cw[0].run), 0), cw2f: fmt(56 * fr('cw2', cd.cw[1].run), 0), cw3f: fmt(56 * fr('cw3', cd.cw[2].run), 0),
      ogRecT: fmt(og.recombTempC, 0), ogH2: fmt(og.h2Pct, 2), n16Rad: fmt(og.n16Rad, 2),
      // Safety / Mark-II PCV
      dwP: fmt(pcv.dwPressKPa, 1), spT: fmt(pcv.spTempC, 1), spL: fmt(pcv.spLevelM, 2), pcvO2: fmt(pcv.o2Pct, 1), pcvH2: fmt(pcv.h2Pct, 2),
      rhrF: fmt(rhr.flowTph, 0), rhrT: fmt(rhr.hxOutTempC, 1),
      slcTnk: fmt((st.slcTank != null ? st.slcTank : 1) * 100, 0),
      rcwT: fmt(sf.rcwTempC, 1),
      edg1rpm: fmt(sf.edg[0].rpm, 0), edg2rpm: fmt(sf.edg[1].rpm, 0), edg3rpm: fmt(sf.edg[2].rpm, 0),
      // Aux / SGTS / Money
      rbDp: fmt(sg.rbDpPa, 0), sgtsDp: fmt(sg.hepaDpKPa, 2), stkRad: fmt(og.stackRad, 2),
      mSales: fmt(bs.money.sales * 1000, 0), mFuel: fmt(bs.money.fuel * 1000, 0),
      mChem: fmt(bs.money.chem * 1000, 0), mRep: fmt(bs.money.repair * 1000, 0), mBal: fmt(bs.money.bal * 1000, 0)
    };
    $$('[data-bv]', viewEl).forEach(function (el) { var k = el.dataset.bv; if (k in V) setTxt(el, V[k]); });

    var M = {
      srm0: nis.srmInserted ? clamp(Math.log10(Math.max(nis.srm[0].cps, 1)) / 6 * 100, 0, 100) : 0,
      srm1: nis.srmInserted ? clamp(Math.log10(Math.max(nis.srm[1].cps, 1)) / 6 * 100, 0, 100) : 0,
      srm2: nis.srmInserted ? clamp(Math.log10(Math.max(nis.srm[2].cps, 1)) / 6 * 100, 0, 100) : 0,
      srm3: nis.srmInserted ? clamp(Math.log10(Math.max(nis.srm[3].cps, 1)) / 6 * 100, 0, 100) : 0,
      irm0: clamp(nis.irm[0].pctScale / 125 * 100, 0, 100), irm1: clamp(nis.irm[1].pctScale / 125 * 100, 0, 100),
      irm2: clamp(nis.irm[2].pctScale / 125 * 100, 0, 100), irm3: clamp(nis.irm[3].pctScale / 125 * 100, 0, 100),
      aprm0: clamp(nis.aprm[0].pct / 125 * 100, 0, 100), aprm1: clamp(nis.aprm[1].pct / 125 * 100, 0, 100),
      aprm2: clamp(nis.aprm[2].pct / 125 * 100, 0, 100), aprm3: clamp(nis.aprm[3].pct / 125 * 100, 0, 100),
      rcSpdA: clamp(rcSpd[0] * 100 / 120 * 100, 0, 100), rcSpdB: clamp(rcSpd[1] * 100 / 120 * 100, 0, 100),
      rcFcvA: clamp(rcFcv[0] * 100, 0, 100), rcFcvB: clamp(rcFcv[1] * 100, 0, 100),
      rxCond: clamp(rw.rxCond / 2 * 100, 0, 100), silica: clamp(rw.silicaPpb / 600 * 100, 0, 100), rwHxT: clamp(rw.hxOutTempC / 100 * 100, 0, 100),
      crdP: clamp(crdP / 12 * 100, 0, 100), sdvLvl: clamp(nis.sdvLevelPct, 0, 100), coolT: clamp(st.coolantTempC / 350 * 100, 0, 100),
      cstA: bs.cst[0] * 100, cstB: bs.cst[1] * 100, hwL: clamp((bs.hw.level + 400) / 800 * 100, 0, 100), hwV: bs.hw.valve * 100,
      dwTank: bs.dw.tank * 100, dwCap: bs.dw.cap * 100, dwCond: clamp(bs.dw.cond / 2 * 100, 0, 100),
      secCond: clamp(bs.secCond / 2 * 100, 0, 100), feedTh: clamp(feedTph / 7000 * 100, 0, 100),
      stmTh: clamp(st.steamFlowKgS * 3.6 / 7000 * 100, 0, 100), feedT: clamp(bs.feedTempC / 250 * 100, 0, 100), fcvPos: clamp(fcvPct, 0, 100),
      vib: clamp(tb.vib / 10 * 100, 0, 100), dexp: clamp((tb.dexp + 4) / 8 * 100, 0, 100),
      brgT: clamp(tb.bearingT / 120 * 100, 0, 100), metT: clamp(tb.metalT / 400 * 100, 0, 100),
      vac: clamp(cd.vac, 0, 100), ogRecT: clamp(og.recombTempC / 480 * 100, 0, 100),
      ogH2: clamp(og.h2Pct / 6 * 100, 0, 100), n16Rad: clamp(og.n16Rad / 5 * 100, 0, 100),
      dwP: clamp((pcv.dwPressKPa - 80) / 240 * 100, 0, 100), spT: clamp(pcv.spTempC / 100 * 100, 0, 100),
      spL: clamp((pcv.spLevelM - 5) / 4 * 100, 0, 100), pcvO2: clamp(pcv.o2Pct / 25 * 100, 0, 100), pcvH2: clamp(pcv.h2Pct / 5 * 100, 0, 100),
      rhrF: clamp(rhr.flowTph / 3000 * 100, 0, 100), rhrT: clamp(rhr.hxOutTempC / 150 * 100, 0, 100),
      rcwT: clamp(sf.rcwTempC / 80 * 100, 0, 100),
      rbDp: clamp((sg.rbDpPa + 200) / 200 * 100, 0, 100), sgtsDp: clamp(sg.hepaDpKPa / 2.5 * 100, 0, 100), stkRad: clamp(og.stackRad / 10 * 100, 0, 100)
    };
    $$('[data-bm]', viewEl).forEach(function (el) { var k = el.dataset.bm; if (k in M) PPPut.S(el, 'left', PPPut.P(clamp(M[k], 0, 100))); });

    var why = nis.rodBlockWhy || [];
    var rcOn = st.recircPumpOn || [false, false], rcFast = st.recircPumpFast || [false, false];
    var rpvMm = st.waterLevelM * 1000;
    var O = {
      srmIn: nis.srmInserted, srmOut: !nis.srmInserted,
      ct1: nis.countTime === 1, ct10: nis.countTime === 10, ct100: nis.countTime === 100,
      irmAuto: nis.irmAutoRange, irmHi: nis.irm.some(function (c) { return c.pctScale >= 85; }),
      mSd: nis.mode === 'shutdown', mRef: nis.mode === 'refuel', mSu: nis.mode === 'startup', mRun: nis.mode === 'run',
      rodBlk: nis.rodBlock,
      wMd: why.indexOf('MODE_SD') >= 0, wIrm: why.indexOf('IRM_UPSCALE') >= 0, wApr: why.indexOf('APRM_FLOW_BIAS') >= 0,
      wSur: why.indexOf('SUR_HI') >= 0, wSdv: why.indexOf('SDV_HI') >= 0,
      sdvO: nis.sdvDrainOpen, sdvC: !nis.sdvDrainOpen,
      suOn: nis.suOn, suOff: !nis.suOn, suHold: !!(nis.hold && nis.hold.active), suAuto: nis.mode === 'run' && !nis.rodBlock,
      rc1On: !!rcOn[0], rc1Off: !rcOn[0], rc2On: !!rcOn[1], rc2Off: !rcOn[1],
      rc1Sl: !!rcOn[0] && !rcFast[0], rc1Fs: !!rcOn[0] && !!rcFast[0],
      rc2Sl: !!rcOn[1] && !rcFast[1], rc2Fs: !!rcOn[1] && !!rcFast[1],
      flAuto: !!st.flowAuto, flMan: !st.flowAuto,
      rw1On: rw.pumps[0].run, rw1Off: !rw.pumps[0].run, rw2On: rw.pumps[1].run, rw2Off: !rw.pumps[1].run,
      rwd0u: rw.demin[0].use, rwd0b: rw.demin[0].bw > 0, rwd1u: rw.demin[1].use, rwd1b: rw.demin[1].bw > 0,
      crd1On: !!(st.crdPumpOn && st.crdPumpOn[0]), crd1Off: !(st.crdPumpOn && st.crdPumpOn[0]),
      crd2On: !!(st.crdPumpOn && st.crdPumpOn[1]), crd2Off: !(st.crdPumpOn && st.crdPumpOn[1]),
      mu1On: bs.mu[0].run, mu1Off: !bs.mu[0].run, mu2On: bs.mu[1].run, mu2Off: !bs.mu[1].run,
      hwA: bs.hw.auto, hwM: !bs.hw.auto,
      cp1On: bs.cp[0].run, cp1Off: !bs.cp[0].run, cp2On: bs.cp[1].run, cp2Off: !bs.cp[1].run, cp3On: bs.cp[2].run, cp3Off: !bs.cp[2].run,
      dwOn: bs.dw.run, dwOff: !bs.dw.run, dwRg: bs.dw.regen > 0,
      pol0u: bs.pol[0].use, pol0r: bs.pol[0].regen > 0, pol1u: bs.pol[1].use, pol1r: bs.pol[1].regen > 0,
      rfp1On: !!fpOn[0], rfp1Off: !fpOn[0], rfp2On: !!fpOn[1], rfp2Off: !fpOn[1], rfp3On: !!fpOn[2], rfp3Off: !fpOn[2],
      lphOn: bs.lphOn, lphOff: !bs.lphOn, hphOn: bs.hphOn, hphOff: !bs.hphOn,
      lvl1: bs.lvlMode.oneElem, lvl3: !bs.lvlMode.oneElem,
      lvlL8: rpvMm >= 800, lvlL3: rpvMm <= -350, lvlL2: rpvMm <= -800, lvlL1: rpvMm <= -1200,
      lubeOn: tb.lube, lubeOff: !tb.lube, ehcOn: tb.ehc, ehcOff: !tb.ehc,
      drnO: tb.drainOpen, drnC: !tb.drainOpen, auxO: tb.auxSt, auxC: !tb.auxSt,
      glOn: tb.gland, glOff: !tb.gland, tgOn: tb.tgear, tgOff: !tb.tgear,
      msrOn: bs.msr.on, msrOff: !bs.msr.on,
      h600: tb.hold === 600, h1200: tb.hold === 1200, h1800: tb.hold === 1800,
      r1: tb.rate === 1, r2: tb.rate === 2, r3: tb.rate === 3,
      tgTrip: !!st.turbineTripped, avrOn: tb.avrOn, avrOff: !tb.avrOn, brkOn: tb.brk, brkOff: !tb.brk,
      cw1On: cd.cw[0].run, cw1Off: !cd.cw[0].run, cw2On: cd.cw[1].run, cw2Off: !cd.cw[1].run, cw3On: cd.cw[2].run, cw3Off: !cd.cw[2].run,
      sj1On: og.sjae[0].run, sj1Off: !og.sjae[0].run, sj2On: og.sjae[1].run, sj2Off: !og.sjae[1].run,
      vbO: cd.vbOpen, vbC: !cd.vbOpen, ogRecOn: og.recombOn, ogRecOff: !og.recombOn, hwcOn: og.hwcOn, hwcOff: !og.hwcOn,
      n2On: pcv.n2Makeup, n2Off: !pcv.n2Makeup, pcvVO: pcv.ventOpen, pcvVC: !pcv.ventOpen,
      rhrOff: rhr.mode === 'off', rhrSdc: rhr.mode === 'sdc', rhrSpc: rhr.mode === 'spc', rhrSpr: rhr.mode === 'spray', rhrLpci: rhr.mode === 'lpci',
      rhr1On: rhr.pumps[0].run, rhr1Off: !rhr.pumps[0].run, rhr2On: rhr.pumps[1].run, rhr2Off: !rhr.pumps[1].run,
      hpcsOn: !!st.hpcsOn, lpcsOn: !!st.lpcsOn, rcicOn: !!st.rcicRun, slcOn: !!st.slcOn,
      adsOn: sf.adsActuated, adsOff: !sf.adsActuated,
      rcw1On: sf.rcw[0].run, rcw1Off: !sf.rcw[0].run, rcw2On: sf.rcw[1].run, rcw2Off: !sf.rcw[1].run,
      rsw1On: sf.rsw[0].run, rsw1Off: !sf.rsw[0].run, rsw2On: sf.rsw[1].run, rsw2Off: !sf.rsw[1].run,
      edg1On: sf.edg[0].run, edg1Off: !sf.edg[0].run, edg2On: sf.edg[1].run, edg2Off: !sf.edg[1].run, edg3On: sf.edg[2].run, edg3Off: !sf.edg[2].run,
      loopOk: !sf.loopLost, loopLost: sf.loopLost,
      busA: !sf.loopLost || sf.edg[0].brk, busB: !sf.loopLost || sf.edg[1].brk, busH: !sf.loopLost || sf.edg[2].brk,
      sgtsOn: sg.run, sgtsOff: !sg.run, malOn: bs.malfunctions, malOff: !bs.malfunctions
    };
    // APRM 1 台ごとの灯(判定は js/bwr-bop.js)。バイパスの操作はまだ無いので、その灯は点かない
    nis.aprm.forEach(function (c, i) {
      O['ap' + i + 'h'] = !!c.hh; O['ap' + i + 'b'] = !!c.hi; O['ap' + i + 'd'] = !!c.dn; O['ap' + i + 'y'] = !!c.bypass;
    });
    Object.keys(bs.byp).forEach(function (k) { O['byp_' + k + '_on'] = !!bs.byp[k]; O['byp_' + k + '_off'] = !bs.byp[k]; });
    $$('[data-bo]', viewEl).forEach(function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); });

    if (PPBoard4.seen('view-nis')) {
      drawInvMChart(bs);
      drawTrend($('#trendNisC'), [
        { get: function (p) { return p.nisIr; }, lo: 0, hi: 125, dec: 0, unit: 'IRM%', color: '#b8321f' },
        { get: function (p) { return p.nisSr; }, lo: 0, hi: 6,   dec: 0, unit: 'lg cps', color: '#27407e' },
        { get: function (p) { return p.nisAp; }, lo: 0, hi: 125, dec: 0, unit: 'APRM%', color: '#2d7a36' }
      ]);
    }
    if (PPBoard4.seen('view-core')) {
      drawPowerFlowMap(bs);
      var ltb = $('#loopTblBody');
      if (ltb) {
        var rOn = st.recircPumpOn || [false, false], rFs = st.recircPumpFast || [false, false];
        PPPut.tbl(ltb, ['', 'numv', 'numv', 'numv', 'numv', 'numv'], [0, 1].map(function (i) {
          return ['Loop ' + (i ? 'B' : 'A'), rOn[i] ? '運転' : '停止', rOn[i] ? (rFs[i] ? '高速' : '低速') : '---', [rcSpd[i] * 100, 0], [rcFcv[i] * 100, 0], [cm.jetDpKPa, 0]];
        }));
      }
      drawTrend($('#trendFeedC'), [
        { get: function (p) { return p.rpvL; },    lo: -1200, hi: 1200, dec: 0, unit: 'mm',  color: '#b8321f' },
        { get: function (p) { return p.feedTph; }, lo: 0,     hi: 7000, dec: 0, unit: 't/h', color: '#27407e' }
      ]);
    }
    if (PPBoard4.seen('view-turb')) {
      if (global.BwrTurbMimic) BwrTurbMimic.update(bs);
      if (global.PPDial) { PPDial.set('dGenHz', tb.genHz); PPDial.set('dGenKv', tb.genKv); PPDial.set('dGenMW', st.electricMW); }
      var nd = $('#syncNeedle');
      if (nd) nd.setAttribute('transform', 'rotate(' + (tb.brk ? 0 : tb.phase).toFixed(1) + ' 50 50)');
      drawTrend($('#trendTurbC'), [
        { get: function (p) { return p.vac; },  lo: 0, hi: 100,  dec: 0, unit: 'kPa', color: '#27407e' },
        { get: function (p) { return p.ogH2; }, lo: 0, hi: 6,    dec: 1, unit: 'H2%', color: '#b8321f' }
      ]);
    }
    if (PPBoard4.seen('view-safe')) {
      drawTrend($('#trendSafeC'), [
        { get: function (p) { return p.spT; },   lo: 0,  hi: 100, dec: 0, unit: '℃', color: '#b8321f' },
        { get: function (p) { return p.dwP; },   lo: 80, hi: 320, dec: 0, unit: 'kPa',  color: '#27407e' }
      ]);
    }
    if (PPBoard4.seen('view-aux')) {
      var activeS = AUX_TRENDS.filter(function (x) { return auxTrendOn[x.k]; });
      drawTrend($('#trendAuxC'), activeS.length ? activeS : [AUX_TRENDS[0]]);
      renderMaintenance(bs);
      var ab = $('#almHistBody');
      if (ab) {
        var ah = bs.alarmHist || [];
        PPPut.H(ab, ah.length ? ah.map(function (a) {
          return '<tr class="lv' + a.lv + '"><td class="num">' + fmtClock(a.t) + '</td><td>' + a.tag + '</td><td>' + a.msg + '</td></tr>';
        }).join('') : '<tr><td colspan="3" style="text-align:center;color:#666">履歴なし</td></tr>');
      }
      var rws = $('#rewSel');
      if (rws && rws._cnt !== bs.snapshots.length) {
        rws._cnt = bs.snapshots.length;
        rws.innerHTML = bs.snapshots.length
          ? bs.snapshots.map(function (x) { return '<option value="' + x.idx + '">' + fmtClock(x.t) + ' 時点</option>'; }).join('')
          : '<option value="">5分経過後に自動記録</option>';
      }
    }
  }

  function reset() {
    hist = []; pfTrail = []; lastHistT = -99; lastPfT = -99;
    selRep = null; selEq = null;
    var rws = $('#rewSel'); if (rws) rws._cnt = -1;
  }

  global.BwrPreviewUI = { render: render, reset: reset, showNotice: showNotice, buildOnce: buildOnce };
})(window);
