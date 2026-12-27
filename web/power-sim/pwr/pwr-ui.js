/*
 * power-sim / 2号機 PWR 412型 8タブ拡張 UI ドライバ (見本用)
 * 1号機 (js/rbmk-ui.js / js/app.js) と同一の描画品質:
 *  - 多軸目盛付き記録紙 (drawTrend: ペンごとの左Y軸目盛 + 分目盛 + 右端三角ペン)
 *  - 全号機共通 現場報告 (61-01 連絡票12行固定 + 61-11 2段構造機器窓3×4)
 *  - PPCtl (切替スイッチ・透明カバー付TG停止・ピストル遮断器) のサブタブ自動構築
 *  - タービン模式板 (PwrTurbMimic) / AFD 運転帯域図 / 1/M 臨界接近曲線 / 発電機丸計器・同期検定器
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

  var TREND_SPAN = 1200; // 20分窓 (1号機と同一)
  var hist = []; (window.PPRecs=window.PPRecs||{}).aux=function(){return hist};   // マルチで記録を全員でそろえる(js/multiplayer.js の recTick)
  var lastHistT = -99;
  var afdTrail = [];
  var lastAfdT = -99;
  var selRep = null, selEq = null;
  var repRows = null, repWins = {};
  var noticeTimer = null;
  var built = false;
  var lastBs = null;

  // 23ch 自由選択記録計 (42-21)
  var AUX_TRENDS = [
    { k: 'th',    label: '熱出力',     color: '#b8321f', get: function (p) { return p.th; },    lo: 0,    hi: 120,  dec: 0, unit: '%' },
    { k: 'mw',    label: '電気出力',   color: '#8a5a14', get: function (p) { return p.mw; },    lo: 0,    hi: 1400, dec: 0, unit: 'MW' },
    { k: 'rcsP',  label: '一次圧力',   color: '#27407e', get: function (p) { return p.rcsP; },  lo: 0,    hi: 20,   dec: 0, unit: 'MPa' },
    { k: 'tAvg',  label: '平均温度',   color: '#2d7a36', get: function (p) { return p.tAvg; },  lo: 260,  hi: 340,  dec: 0, unit: '℃' },
    { k: 'pzr',   label: '加圧器水位', color: '#6a3d9a', get: function (p) { return p.pzr; },   lo: 0,    hi: 100,  dec: 0, unit: '%' },
    { k: 'sgP',   label: 'SG圧力',     color: '#1b7a7a', get: function (p) { return p.sgP; },   lo: 0,    hi: 10,   dec: 0, unit: 'MPa' },
    { k: 'sgL',   label: 'SG水位',     color: '#c46a10', get: function (p) { return p.sgL; },   lo: 0,    hi: 140,  dec: 0, unit: '%' },
    { k: 'boron', label: 'ホウ素',     color: '#4a5568', get: function (p) { return p.boron; }, lo: 0,    hi: 2500, dec: 0, unit: 'ppm' },
    { k: 'afd',   label: 'AFD ΔI',     color: '#b8255f', get: function (p) { return p.afd; },   lo: -30,  hi: 30,   dec: 0, unit: '%' },
    { k: 'rpm',   label: '回転数',     color: '#7a4b1e', get: function (p) { return p.rpm; },   lo: 0,    hi: 2400, dec: 0, unit: 'rpm' },
    { k: 'vac',   label: '復水器真空', color: '#1b6d85', get: function (p) { return p.vac; },   lo: 0,    hi: 100,  dec: 0, unit: 'kPa' },
    { k: 'logN',  label: 'LOG FLUX',   color: '#1e6b52', get: function (p) { return p.logN; },  lo: -8,   hi: 1,    dec: 0, unit: 'dec' },
    { k: 'dnbr', label: 'DNBR', color: '#0f5c8a', get: function (p) { return p.dnbr; }, lo: 0, hi: 4, dec: 1, unit: '' },
    { k: 'vib', label: '軸振動', color: '#9a3412', get: function (p) { return p.vib; }, lo: 0, hi: 10, dec: 1, unit: 'mm/s' },
    { k: 'feed', label: '給水流量', color: '#5b7f1a', get: function (p) { return p.feed; }, lo: 0, hi: 120, dec: 0, unit: '%' },
    { k: 'da', label: '脱気器水位', color: '#7b5ea7', get: function (p) { return p.da; }, lo: 0, hi: 3.2, dec: 1, unit: 'm' },
    { k: 'hw', label: 'ホットウェル', color: '#a86b00', get: function (p) { return p.hw; }, lo: -400, hi: 400, dec: 0, unit: 'mm' },
    { k: 'vct', label: 'VCT 水位', color: '#3a6ea5', get: function (p) { return p.vct; }, lo: 0, hi: 100, dec: 0, unit: '%' },
    { k: 'sealT', label: 'シール温度', color: '#c2410c', get: function (p) { return p.sealT; }, lo: 0, hi: 150, dec: 0, unit: '℃' },
    { k: 'rwst', label: 'RWST 残量', color: '#20639b', get: function (p) { return p.rwst; }, lo: 0, hi: 100, dec: 0, unit: '%' },
    { k: 'sump', label: 'CV サンプ', color: '#6b4f9d', get: function (p) { return p.sump; }, lo: 0, hi: 100, dec: 0, unit: '%' },
    { k: 'ccwT', label: 'CCW 温度', color: '#2f855a', get: function (p) { return p.ccwT; }, lo: 0, hi: 80, dec: 0, unit: '℃' },
    { k: 'cvP', label: 'CV 圧力', color: '#8b1e3f', get: function (p) { return p.cvP; }, lo: 80, hi: 400, dec: 0, unit: 'kPa' }
  ];
  var auxTrendOn = { th: true, rcsP: true, tAvg: true, afd: true };

  function showNotice(msg) {
    if (!document.body.classList.contains('sim-mobile')) return;   // 盤の上に浮き出る文は出さない(スマホだけ今までどおり)
    var el = $('#bopNotice');
    if (!el || !msg) return;
    el.textContent = msg;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, 5500);
  }

  // ---- 1号機 js/app.js と同一仕様の多軸目盛付き記録計 ----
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

    // 記録紙下地 & 目盛格子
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

    // ペンごとの左Y軸目盛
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

    // 右端の現在値三角ペン
    S.forEach(function (q) {
      var lv = q.se.get(hist[hist.length - 1]);
      if (lv == null || !isFinite(lv)) return;
      var yy = y1 - clamp((lv - q.lo) / (q.hi - q.lo), 0, 1) * (y1 - y0);
      ctx.fillStyle = q.se.color;
      ctx.beginPath(); ctx.moveTo(x1 + 0.5 * k, yy); ctx.lineTo(x1 + 7 * k, yy - 4 * k); ctx.lineTo(x1 + 7 * k, yy + 4 * k); ctx.closePath(); ctx.fill();
    });
  }

  // ---- AFD (ΔI) 運転帯域図 ----
  function drawAfdChart(bs) {
    var cv = $('#afdChart'); if (!cv) return;
    var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f1ecd9'; ctx.fillRect(0, 0, W, H);
    var pl = 34 * k, pr = 12 * k, pt = 12 * k, pb = 22 * k;
    var pw = W - pl - pr, ph = H - pt - pb;
    var xOf = function (afd) { return pl + ((afd + 30) / 60) * pw; };
    var yOf = function (pwr) { return pt + (1 - clamp(pwr, 0, 115) / 115) * ph; };

    ctx.strokeStyle = '#c8be9f'; ctx.lineWidth = 1;
    ctx.font = (9.5 * k) + "px 'Power Panel Meiban','Power Panel Maru',monospace";
    ctx.fillStyle = '#2a2b27';
    [-30, -20, -10, 0, 10, 20, 30].forEach(function (v) {
      var x = xOf(v);
      ctx.strokeStyle = v === 0 ? '#8a7f63' : '#d2c7a9';
      ctx.beginPath(); ctx.moveTo(x, pt); ctx.lineTo(x, pt + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText((v > 0 ? '+' : '') + v, x, H - 6 * k);
    });
    [0, 25, 50, 75, 100].forEach(function (p) {
      var y = yOf(p);
      ctx.strokeStyle = p === 100 ? '#8a7f63' : '#d2c7a9';
      ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(pl + pw, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(p + '%', pl - 4 * k, y + 3 * k);
    });

    // 許容外枠 (Westinghouse RAOC 許容帯域)
    ctx.beginPath();
    ctx.moveTo(xOf(-28), yOf(0)); ctx.lineTo(xOf(-22), yOf(50)); ctx.lineTo(xOf(-12), yOf(100));
    ctx.lineTo(xOf(8), yOf(100)); ctx.lineTo(xOf(18), yOf(50)); ctx.lineTo(xOf(28), yOf(0));
    ctx.closePath();
    ctx.fillStyle = 'rgba(72, 130, 62, 0.17)'; ctx.fill();
    ctx.strokeStyle = '#3c6e35'; ctx.lineWidth = 1.6 * k; ctx.stroke();

    // 目標帯域 (目標 ΔI ±5%)
    ctx.beginPath();
    ctx.moveTo(xOf(-5), yOf(0)); ctx.lineTo(xOf(-7), yOf(100));
    ctx.lineTo(xOf(3), yOf(100)); ctx.lineTo(xOf(5), yOf(0));
    ctx.closePath();
    ctx.fillStyle = 'rgba(36, 86, 168, 0.17)'; ctx.fill();
    ctx.strokeStyle = '#2456a8'; ctx.lineWidth = 1.2 * k; ctx.setLineDash([4 * k, 3 * k]); ctx.stroke(); ctx.setLineDash([]);

    // 軌跡
    if (afdTrail.length > 1) {
      ctx.strokeStyle = 'rgba(180, 46, 31, 0.65)'; ctx.lineWidth = 1.3 * k;
      ctx.beginPath();
      afdTrail.forEach(function (pt0, idx) {
        var xx = xOf(clamp(pt0.afd, -30, 30)), yy = yOf(pt0.p);
        idx ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      });
      ctx.stroke();
    }

    // 現在運転点
    var pwrPct = clamp(bs.core.thermalFrac * 100, 0, 112);
    var afd = clamp(bs.afdPct, -30, 30);
    var px = xOf(afd), py = yOf(pwrPct);
    var dev = Math.abs(bs.afdPct - bs.afdTarget);
    ctx.fillStyle = (pwrPct > 20 && dev > 5) ? '#d42a1e' : '#141614';
    ctx.beginPath(); ctx.arc(px, py, 4.2 * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4 * k; ctx.stroke();
    ctx.strokeStyle = '#5d574a'; ctx.lineWidth = k; ctx.strokeRect(pl, pt, pw, ph);
  }

  // ---- 1/M 臨界接近曲線 (横軸: ホウ素 ppm, 右ほど低濃度=臨界接近) ----
  function drawInvMChart(bs) {
    var cv = $('#invMC'); if (!cv) return;
    var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f1ecd9'; ctx.fillRect(0, 0, W, H);
    var pl = 36 * k, pr = 10 * k, pt = 10 * k, pb = 18 * k;
    var pw = W - pl - pr, ph = H - pt - pb;
    var bMax = 2200, bMin = 800;
    var xOf = function (b) { return pl + ((bMax - clamp(b, bMin, bMax)) / (bMax - bMin)) * pw; };
    var yOf = function (y) { return pt + (1 - clamp(y, 0, 1.2) / 1.2) * ph; };

    ctx.font = (9 * k) + "px 'Power Panel Meiban','Power Panel Maru',monospace";
    ctx.fillStyle = '#2a2b27';
    [2200, 1800, 1400, 1000].forEach(function (b) {
      var x = xOf(b);
      ctx.strokeStyle = '#c8be9f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, pt); ctx.lineTo(x, pt + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(String(b), x, H - 4 * k);
    });
    [0, 0.5, 1.0].forEach(function (v) {
      var y = yOf(v);
      ctx.strokeStyle = v === 0 ? '#6e6650' : '#c8be9f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(pl + pw, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(v.toFixed(1), pl - 4 * k, y + 3 * k);
    });
    ctx.textAlign = 'left'; ctx.fillText('ppm', 2 * k, H - 4 * k);

    // ECP 臨界予測縦破線
    if (bs.nis.ecpBoron != null) {
      var xe = xOf(bs.nis.ecpBoron);
      ctx.strokeStyle = '#27407e'; ctx.lineWidth = 1.2 * k; ctx.setLineDash([3 * k, 3 * k]);
      ctx.beginPath(); ctx.moveTo(xe, pt); ctx.lineTo(xe, pt + ph); ctx.stroke();
      ctx.setLineDash([]);
    }
    var pts = bs.nis.invMPoints || [];
    if (pts.length >= 2) {
      ctx.strokeStyle = '#b8321f'; ctx.lineWidth = 1.5 * k;
      ctx.beginPath();
      pts.forEach(function (pt0, i) {
        var xx = xOf(pt0.x), yy = yOf(pt0.invM);
        i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      });
      ctx.stroke();
      if (bs.nis.predBoron != null) {
        var last = pts[pts.length - 1];
        ctx.strokeStyle = '#b8321f'; ctx.setLineDash([4 * k, 3 * k]);
        ctx.beginPath(); ctx.moveTo(xOf(last.x), yOf(last.invM)); ctx.lineTo(xOf(bs.nis.predBoron), yOf(0)); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    pts.forEach(function (pt0) {
      ctx.fillStyle = '#b8321f';
      ctx.beginPath(); ctx.arc(xOf(pt0.x), yOf(pt0.invM), 3 * k, 0, Math.PI * 2); ctx.fill();
    });
    ctx.strokeStyle = '#5d574a'; ctx.lineWidth = k; ctx.strokeRect(pl, pt, pw, ph);
  }

  // ---- 保存・読込スロット (5枠, localStorage) ----
  var SAVE_KEY = 'pps_pwr_slot_';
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

  // ---- 初期構築 (全号機共通 現場報告 + 12連インターロック切替 + サブタブ PPCtl 部品化) ----
  function buildOnce() {
    if (built) return;
    built = true;
    var B = global.PwrBOP;

    // 1. インターロック盤 (65-01: 1号機 rbmk.html と同一 DOM — 後で PPCtl.sel で12個すべてロータリー切替スイッチ化)
    var ig = $('#ilkGrid');
    if (ig && B && B.BYP_DEF) {
      ig.innerHTML = B.BYP_DEF.map(function (d) {
        return '<div><span class="pps-npl">' + d.ja + '<small>' + d.sub + '</small></span>'
          + '<span class="brow b2"><button data-bact="byp-' + d.k + '-off" data-bo="byp_' + d.k + '_off">使用</button>'
          + '<button data-bact="byp-' + d.k + '-on" data-bo="byp_' + d.k + '_on">除外</button></span></div>';
      }).join('');
    }

    // 2. 全号機共通 現場報告 (61-01: 固定12行) & 修理・交換 (61-11: 2段構造12設備窓) — 1号機 js/rbmk-ui.js と同一仕様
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
        return {
          row: row, tm: row.querySelector('.c-tm'), eq: row.querySelector('.c-eq'),
          stx: row.querySelector('.stx'), rem: row.querySelector('.rem'), stamp: row.querySelector('.stamp')
        };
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
        repWins[B.REPAIR_LIST[idx]] = {
          win: u.querySelector('.repwin'),
          wlt: u.querySelector('.wlt'),
          wt: u.querySelector('.wt')
        };
      });
    }

    // 3. 自由選択記録計チェックボックス (42-21)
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
      if ($('#dGenMW')) PPDial.fill('dGenMW', { min: 0, max: 1400, major: 350, minor: 5, unit: 'MW', digits: 0 });
      if ($('#syncSvg')) PPDial.syncFill('syncSvg', 'syncNeedle');
    }

    // 5. サブタブの操作部品を PPCtl (切替スイッチ・カバー付停止・ピストル遮断器) で 1号機同等に組み上げ
    if (global.PPCtl) {
      var A = function (a) { return '[data-bact="' + a + '"]'; };
      var sels = [
        [A('ctime-1'), A('ctime-10'), A('ctime-100')],
        { b: [A('bank-S'), A('bank-A'), A('bank-B'), A('bank-C'), A('bank-D')], span: 180 },
        [A('orif-45'), A('orif-75'), A('orif-120')],
        [A('lvl-1e'), A('lvl-3e')],
        [A('fv-startup'), A('fv-main')],
        [A('hold-600'), A('hold-1200'), A('hold-1800')],
        [A('rate-1'), A('rate-2'), A('rate-3')],
        [A('dump-tavg'), A('dump-press'), A('dump-man')],
        [A('safe-rwst'), A('safe-sump')]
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
      if (bOff && bOn) PPCtl.pistol(bOff, bOn, { offLabel: '開放', onLabel: '投入', poll: true, isOn: function () { return !!(global.__pwrBop && global.__pwrBop.tb.brk); } });
    }

    // 6. 保存・読込モーダル (#simbar ボタン) & 巻き戻し
    refreshSaveSlots();
    var sm = $('#saveModal'), sb = $('#saveOpenBtn'), sc = $('#saveCloseBtn');
    if (sb && sm) sb.addEventListener('click', function () { refreshSaveSlots(); sm.classList.add('act'); });
    if (sc && sm) sc.addEventListener('click', function () { sm.classList.remove('act'); });
    if (sm) sm.addEventListener('click', function (e) { if (e.target === sm) sm.classList.remove('act'); });

    // 7. グローバル click デリゲート
    document.addEventListener('click', function (e) {
      var bop = global.__pwrBop;
      if (!bop) return;
      var sv = e.target.closest && e.target.closest('[data-save]');
      if (sv) {
        var slot = +sv.dataset.save;
        var st = bop.getState();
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
          hist = []; afdTrail = []; lastHistT = -99; lastAfdT = -99;
          if (sm) sm.classList.remove('act');
          showNotice('枠 ' + (lslot + 1) + ' を読込完了');
          if (global.__pwrRenderNow) global.__pwrRenderNow();
        }
        return;
      }
      var ru = e.target.closest && e.target.closest('[data-repeq]');
      if (ru) {
        selEq = ru.dataset.repeq; selRep = -1;
        bop.act('rep-open-' + selEq);
        if (global.__pwrRenderNow) global.__pwrRenderNow();
        return;
      }
      var el = e.target.closest && e.target.closest('[data-bact]');
      if (!el) return;
      if (el.classList.contains('nogo')) return;
      var act = el.dataset.bact;
      if (act === 'ack-hist') {
        var ackB = $('#almAck'); if (ackB) ackB.click();
        return;
      }
      if (act === 'rod-step-out') { bop.sim.moveRods(-4 / 228); if (global.__pwrRenderNow) global.__pwrRenderNow(); return; }
      if (act === 'rod-step-in')  { bop.sim.moveRods(4 / 228);  if (global.__pwrRenderNow) global.__pwrRenderNow(); return; }
      var res = bop.act(act);
      if (typeof res === 'string') { showNotice(res); if (!document.body.classList.contains('sim-mobile')) PPPut.blocked(bop, res); }
      if (global.__pwrRenderNow) global.__pwrRenderNow();
    });

    var rw = $('#btnRewind');
    if (rw) rw.addEventListener('click', function () {
      var bop = global.__pwrBop, sel = $('#rewSel');
      if (!bop || !sel || sel.value === '') return;
      var idx = +sel.value, snap = bop.snapshots[idx];
      if (!snap) return;
      if (bop.restore(snap.data)) {
        hist = []; afdTrail = []; lastHistT = -99; lastAfdT = -99;
        showNotice(fmtClock(snap.t) + ' 時点へ巻き戻しました');
        if (global.__pwrRenderNow) global.__pwrRenderNow();
      }
    });
  }

  // ---- 現場報告 (61-01) ・ 修理・交換 (61-11) の描画 (1号機 js/rbmk-ui.js と同一仕様) ----
  function renderMaintenance(bs) {
    var B = global.PwrBOP;
    var reps = bs.reports || [];
    setTxt($('#repCnt'), reps.length + '/12');
    var tgt = null;
    if (selRep != null && selRep >= 0) reps.forEach(function (r) { if (r.id === selRep) tgt = r; });
    if (!tgt && selEq) reps.forEach(function (r) { if (r.eq === selEq && !tgt) tgt = r; });
    if (!tgt) reps.forEach(function (r) { if (r.st === 'new' && !tgt) tgt = r; });
    setTxt($('#repTgtNo'), tgt ? '#' + String(tgt.id).padStart(2, '0') : '');
    setTxt($('#repTgtNm'), tgt ? (tgt.name + ' / ' + (tgt.msg || tgt.what)) : '未対応報告なし');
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
          setTxt(rr.tm, fmtClock(r.t));
          setTxt(rr.eq, r.name);
          setTxt(rr.stx, r.msg || r.what || "");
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

  // ---- メイン描画 (毎フレーム呼ばれる) ----
  function render(bs, activeView) {
    buildOnce();
    lastBs = bs;
    var fr = function (k, on) { var x = bs.fr && bs.fr[k]; return x == null ? (on ? 1 : 0) : x; };   // 途中の割合(js/drive.js)
    var st = bs.core, nis = bs.nis, cv = bs.cvcs, tb = bs.tb, cd = bs.cond, sf = bs.safe, prt = bs.prt || {}, vt = bs.vent || {};
    var porvP = st.porvAutoOpen ? 1 : Math.max(st.pv.porv1 ? st.pv.porv1.p : 0, st.pv.porv2 ? st.pv.porv2.p : 0);

    // 履歴サンプリング (2秒間隔・20分保持)
    if (hist.length === 0 || st.t - lastHistT >= 2) {
      lastHistT = st.t;
      hist.push({
        t: st.t,
        th: st.thermalFrac * 100,
        mw: st.electricMW,
        rcsP: st.primaryPressureMPa,
        tAvg: st.tAvgC,
        pzr: st.pressurizerLevelFrac * 100,
        sgP: st.sgPressureMPa,
        sgL: st.sgLevelFrac * 100,
        boron: st.boronPpm,
        afd: bs.afdPct,
        dnbr: bs.dnbr,
        vct: cv.vctLevel,
        sealT: cv.sealTempC,
        rpm: tb.rpm,
        vac: cd.vac,
        vib: tb.vib,
        da: bs.da.level,
        hw: bs.hw.level,
        feed: st.feedFlowFrac * 100,
        logN: Math.log10(Math.max(st.powerFrac, 1e-9)),
        nisIr: Math.log10(Math.max(nis.ir[0].amp, 1e-11)),
        nisSr: nis.sr[0].hv ? Math.log10(Math.max(nis.sr[0].cps, 1)) : null,
        nisPr: nis.pr[0].pct,
        rwst: sf.rwstPct,
        sump: sf.sumpPct,
        ccwT: sf.ccwTempC,
        cvP: st.cvPressureKPa
      });
      if (hist.length > 620) hist.shift();
    }
    if (afdTrail.length === 0 || st.t - lastAfdT >= 10) {
      lastAfdT = st.t;
      afdTrail.push({ afd: bs.afdPct, p: st.thermalFrac * 100 });
      if (afdTrail.length > 60) afdTrail.shift();
    }

    if (activeView === 'dia') return;

    // 共通データ辞書
    var sr0 = nis.sr[0], sr1 = nis.sr[1], ir0 = nis.ir[0], ir1 = nis.ir[1];
    var sur = function (c) { return c.rate * (60 / Math.LN10); };
    var per = function (c) { return Math.abs(c.rate) > 1e-4 ? (1 / c.rate) : Infinity; };
    var perStr = function (c) { var p = per(c); return (!isFinite(p) || Math.abs(p) > 9999) ? '----' : sgn(p, 0); };
    var mfwAOn = !!(st.mfwRun && st.mfwRun[0]), mfwBOn = !!(st.mfwRun && st.mfwRun[1]);
    var mfwCount = (mfwAOn ? 1 : 0) + (mfwBOn ? 1 : 0) + (bs.mfwStartPump ? 1 : 0);
    var totalFeedTh = st.feedFlowFrac * 6812;
    var mfS = st.mfwF || [mfwAOn ? 1 : 0, mfwBOn ? 1 : 0], mfF = [mfS[0], mfS[1], fr('smfp', bs.mfwStartPump)];
    var perMfw = totalFeedTh / Math.max(mfF[0] + mfF[1] + mfF[2], 0.05);   // 分け前は回転に合わせる
    var cwRunN = cd.cw.filter(function (c) { return c.run; }).length;
    var avgFoul = bs.loops.reduce(function (a, l) { return a + l.sgFouling; }, 0) / 4 * 100;

    var V = {
      // 核計装 NIS
      sr1: sr0.hv ? fmt(sr0.cps, sr0.cps < 100 ? 1 : 0) : 'OFF',
      sr2: sr1.hv ? fmt(sr1.cps, sr1.cps < 100 ? 1 : 0) : 'OFF',
      sr1sur: sr0.hv ? sgn(sur(sr0), 2) : '----',
      sr2sur: sr1.hv ? sgn(sur(sr1), 2) : '----',
      ir1: fmt(Math.log10(Math.max(ir0.amp, 1e-11)), 2),
      ir2: fmt(Math.log10(Math.max(ir1.amp, 1e-11)), 2),
      ir1per: perStr(ir0), ir2per: perStr(ir1),
      ir1sur: sgn(sur(ir0), 2), ir2sur: sgn(sur(ir1), 2),
      pr1: fmt(nis.pr[0].pct, 1), pr2: fmt(nis.pr[1].pct, 1),
      pr3: fmt(nis.pr[2].pct, 1), pr4: fmt(nis.pr[3].pct, 1),
      pr1di: sgn(nis.pr[0].top - nis.pr[0].bot, 1),
      pr2di: sgn(nis.pr[1].top - nis.pr[1].bot, 1),
      pr3di: sgn(nis.pr[2].top - nis.pr[2].bot, 1),
      pr4di: sgn(nis.pr[3].top - nis.pr[3].bot, 1),
      nisFluxPct: fmt(st.powerFrac * 100, st.powerFrac < 0.01 ? 4 : 1),
      nisFlowPct: fmt(st.flowFrac * 100, 0),
      nisAfd: sgn(bs.afdPct, 1),
      suEcp: nis.ecpBoron != null ? fmt(nis.ecpBoron, 0) : '----',
      suBoron: fmt(st.boronPpm, 0),
      suPred: nis.predBoron != null ? fmt(nis.predBoron, 0) : '----',
      suInvM: nis.invMPoints.length ? fmt(nis.invMPoints[nis.invMPoints.length - 1].invM, 3) : '-.---',
      suHoldT: (nis.hold && nis.hold.active) ? fmt(nis.hold.stableS, 0) : '--',

      // 炉心・CVCS・加圧器PRT
      bkS: fmt((1 - (st.shutdownBankInsertion || 0)) * 228, 0),
      bkA: fmt(bs.banks.A, 0), bkB: fmt(bs.banks.B, 0), bkC: fmt(bs.banks.C, 0), bkD: fmt(bs.banks.D, 0),
      afdPct: sgn(bs.afdPct, 1), afdTgt: sgn(bs.afdTarget, 1),
      afdOut: fmt(Math.floor(bs.afdOutMin), 0), afdPen: fmt(Math.floor(bs.afdPenMin), 0),
      dnbr: fmt(bs.dnbr, 2),
      xeTop: fmt(bs.xeTop * 100, 0), xeBot: fmt(bs.xeBot * 100, 0),
      rhoPcm: sgn(st.reactivity ? st.reactivity.totalPcm : 0, 0),
      vctL: fmt(cv.vctLevel, 1), vctH2: fmt(cv.vctH2KPa, 0),
      batL: fmt(cv.batLevel, 1), rmwL: fmt(cv.rmwstLevel, 1),
      ltdT: fmt(cv.letdownTempC, 1),
      dem0: fmt(cv.demin[0].cap * 100, 0), dem1: fmt(cv.demin[1].cap * 100, 0),
      rcsCond: fmt(cv.rcsCond, 2),
      sealF: fmt(cv.sealFlowLpm, 1), sealT: fmt(cv.sealTempC, 1), sealLk: fmt(cv.sealLeakKgS, 2),
      htrPct: fmt((st.pressurizerHeaterFrac || 0) * 100, 0),
      sprPct: fmt((st.pressurizerSprayFrac || 0) * 100, 0),
      prtL: fmt(prt.levelPct != null ? prt.levelPct : 72, 1),
      prtT: fmt(prt.tempC != null ? prt.tempC : 39, 1),
      prtP: fmt(prt.pressKPa != null ? prt.pressKPa : 120, 0),

      // 給水・復水
      dwFlow: fmt(bs.dw.flow, 0), dwTank: fmt(bs.dw.tank * 100, 0), dwCap: fmt(bs.dw.cap * 100, 0), dwCond: fmt(bs.dw.cond, 2),
      cstA: fmt(bs.cst[0] * 100, 0), cstB: fmt(bs.cst[1] * 100, 0),
      hwL: fmt(bs.hw.level, 0), hwV: fmt(bs.hw.valve * 100, 0),
      cpF: fmt(bs.cpFlowTph, 0), cpN: String(bs.cp.filter(function (c) { return c.run; }).length),
      pol0: fmt(bs.pol[0].cap * 100, 0), pol1: fmt(bs.pol[1].cap * 100, 0),
      secCond: fmt(bs.secCond, 2), feedT: fmt(bs.feedTempC, 1),
      daL: fmt(bs.da.level, 2), daP: fmt(bs.da.press, 2),
      daLv: fmt(bs.da.lvValve * 100, 0), daSt: fmt(bs.da.stValve * 100, 0),
      mfwN: String(mfwCount),
      mfwAf: fmt(mfF[0] * perMfw, 0), mfwBf: fmt(mfF[1] * perMfw, 0), smfpF: fmt(mfF[2] * perMfw, 0),
      sgLvl: fmt(st.sgLevelFrac * 100, 1),
      feedTh: fmt(totalFeedTh, 0),
      stmTh: fmt(st.steamFlowFrac * 6812, 0),
      sgbdF: fmt(bs.xv.sgbdV * bs.sgbd.flowPct, 0),
      sgFoul: fmt(avgFoul, 1),

      // タービン・復水器
      lubeP: fmt(0.15 * fr('lube', tb.lube), 2), ehcP: fmt(11.0 * fr('ehc', tb.ehc), 1),
      auxP: fmt(1.20 * fr('auxst', tb.auxSt), 2), glP: fmt(0.03 * fr('gland', tb.gland) * fr('auxst', tb.auxSt), 2),
      tgRpm: fmt(tb.rpm, 0),
      msrT: fmt(tb.msrTempC, 0), moist: fmt(tb.moisturePct, 1),
      tbRpm: fmt(tb.rpm, 0), tbRef: fmt(tb.rpmRef, 0),
      vib: fmt(tb.vib, 1), dexp: sgn(tb.dexp, 1), brgT: fmt(tb.bearingT, 0), metT: fmt(tb.metalT, 0),
      gridHz: fmt(bs.gridHz || 60, 2), h2P: fmt(tb.h2PressMPa, 2),
      vac: fmt(cd.vac, 1),
      cw1f: fmt(58 * fr('cw1', cd.cw[0].run), 0), cw2f: fmt(58 * fr('cw2', cd.cw[1].run), 0), cw3f: fmt(58 * fr('cw3', cd.cw[2].run), 0),
      dumpF: fmt((st.steamDumpFrac || 0) * 6812, 0),
      dumpPos: fmt((st.steamDumpFrac || 0) * 100, 0),
      dumpSet: fmt(bs.dump.pSetMPa, 2),

      // 安全系・補機
      rwst: fmt(sf.rwstPct, 1), sump: fmt(sf.sumpPct, 1),
      accP: fmt(sf.accPressMPa, 2), accL: fmt(sf.accLevelPct, 0), accF: fmt(sf.accFlowTh, 0),
      ccwT: fmt(sf.ccwTempC, 1),
      edg1rpm: fmt(sf.edg[0].rpm, 0), edg2rpm: fmt(sf.edg[1].rpm, 0),
      edg1ld: fmt(sf.edg[0].loadPct, 0), edg2ld: fmt(sf.edg[1].loadPct, 0),
      busAKv: fmt((!sf.loopLost || sf.edg[0].brk) ? 6.90 : 0.00, 2),
      busBKv: fmt((!sf.loopLost || sf.edg[1].brk) ? 6.90 : 0.00, 2),
      cvP2: fmt(st.cvPressureKPa, 1), cvT2: fmt(st.cvTempC, 1),
      cvH2: fmt(clamp((st.damaged ? 2.4 : 0.05) + (cv.sealLeakKgS > 0 ? 0.35 : 0) - 0.8 * fr('h2rec', vt.h2Recomb), 0.02, 5.0), 2),
      siFlow2: st.siCmd ? fmt(st.siFlowTh, 0) : '---',
      rhrOut2: (st.rhrCmd && st.rhrOutletC != null) ? fmt(st.rhrOutletC, 0) : '---',
      cvsSt2: st.cvsCmd ? '散水' : '停止',

      // 記録・保守 (アニュラス換気・N-16・収支)
      hepaDp: fmt(vt.hepaDpKPa != null ? vt.hepaDpKPa : 0.45, 2),
      n16Rad: fmt(vt.n16Rad != null ? vt.n16Rad : 0.12, 2),
      mSales: fmt(bs.money.sales * 1000, 0),
      mFuel:  fmt(bs.money.fuel * 1000, 0),
      mChem:  fmt(bs.money.chem * 1000, 0),
      mRep:   fmt(bs.money.repair * 1000, 0),
      mBal:   fmt(bs.money.bal * 1000, 0)
    };

    var viewEl = $('#views');   // 1 つのタブに、いくつかの画面の欄が並ぶことがある(js/board4.js)
    if (!viewEl) return;

    $$('[data-bv]', viewEl).forEach(function (el) {
      var k = el.dataset.bv;
      if (k in V) setTxt(el, V[k]);
    });

    // 帯指示計マーク位置 (0..100%)
    var bS = (1 - (st.shutdownBankInsertion || 0)) * 228;
    var cvH2Val = clamp((st.damaged ? 2.4 : 0.05) + (cv.sealLeakKgS > 0 ? 0.35 : 0) - 0.8 * fr('h2rec', vt.h2Recomb), 0.02, 5.0);
    var M = {
      sr1: sr0.hv ? clamp(Math.log10(Math.max(sr0.cps, 1)) / 6 * 100, 0, 100) : 0,
      sr2: sr1.hv ? clamp(Math.log10(Math.max(sr1.cps, 1)) / 6 * 100, 0, 100) : 0,
      ir1: clamp((Math.log10(Math.max(ir0.amp, 1e-11)) + 11) / 8 * 100, 0, 100),
      ir2: clamp((Math.log10(Math.max(ir1.amp, 1e-11)) + 11) / 8 * 100, 0, 100),
      pr1: clamp(nis.pr[0].pct / 125 * 100, 0, 100),
      pr2: clamp(nis.pr[1].pct / 125 * 100, 0, 100),
      pr3: clamp(nis.pr[2].pct / 125 * 100, 0, 100),
      pr4: clamp(nis.pr[3].pct / 125 * 100, 0, 100),
      bkS: clamp(bS / 240 * 100, 0, 100),
      bkA: clamp(bs.banks.A / 240 * 100, 0, 100),
      bkB: clamp(bs.banks.B / 240 * 100, 0, 100),
      bkC: clamp(bs.banks.C / 240 * 100, 0, 100),
      bkD: clamp(bs.banks.D / 240 * 100, 0, 100),
      vctL: clamp(cv.vctLevel, 0, 100), batL: clamp(cv.batLevel, 0, 100), rmwL: clamp(cv.rmwstLevel, 0, 100),
      ltdT: clamp(cv.letdownTempC / 100 * 100, 0, 100),
      sealF: clamp(cv.sealFlowLpm / 40 * 100, 0, 100), sealT: clamp(cv.sealTempC / 150 * 100, 0, 100),
      prtL: clamp(prt.levelPct != null ? prt.levelPct : 72, 0, 100),
      prtT: clamp((prt.tempC != null ? prt.tempC : 39) / 160 * 100, 0, 100),
      prtP: clamp((prt.pressKPa != null ? prt.pressKPa : 120) / 800 * 100, 0, 100),
      dwTank: bs.dw.tank * 100, dwCap: bs.dw.cap * 100, dwCond: clamp(bs.dw.cond / 2 * 100, 0, 100),
      cstA: bs.cst[0] * 100, cstB: bs.cst[1] * 100,
      hwL: clamp((bs.hw.level + 400) / 800 * 100, 0, 100), hwV: bs.hw.valve * 100,
      secCond: clamp(bs.secCond / 2 * 100, 0, 100),
      daL: clamp(bs.da.level / 3.2 * 100, 0, 100), daP: clamp(bs.da.press / 1.0 * 100, 0, 100),
      daLv: bs.da.lvValve * 100, daSt: bs.da.stValve * 100,
      sgbdF: bs.xv.sgbdV * bs.sgbd.flowPct,
      sgFoul: clamp(avgFoul / 30 * 100, 0, 100),
      vib: clamp(tb.vib / 10 * 100, 0, 100), dexp: clamp((tb.dexp + 4) / 8 * 100, 0, 100),
      brgT: clamp(tb.bearingT / 120 * 100, 0, 100), metT: clamp(tb.metalT / 400 * 100, 0, 100),
      vac: clamp(cd.vac, 0, 100),
      dumpF: clamp((st.steamDumpFrac || 0) * 6812 / 4000 * 100, 0, 100),
      dumpPos: clamp((st.steamDumpFrac || 0) * 100, 0, 100),
      rwst: sf.rwstPct, sump: sf.sumpPct,
      accP: clamp(sf.accPressMPa / 6 * 100, 0, 100), accL: sf.accLevelPct,
      ccwT: clamp(sf.ccwTempC / 80 * 100, 0, 100),
      cvP2: clamp((st.cvPressureKPa - 80) / 320 * 100, 0, 100),
      cvT2: clamp(st.cvTempC / 160 * 100, 0, 100),
      cvH2: clamp(cvH2Val / 5 * 100, 0, 100),
      hepaDp: clamp((vt.hepaDpKPa != null ? vt.hepaDpKPa : 0.45) / 2.5 * 100, 0, 100),
      n16Rad: clamp((vt.n16Rad != null ? vt.n16Rad : 0.12) / 4 * 100, 0, 100)
    };
    $$('[data-bm]', viewEl).forEach(function (el) {
      var k = el.dataset.bm;
      if (k in M) PPPut.S(el, 'left', PPPut.P(clamp(M[k], 0, 100)));
    });

    // 点灯・選択状態フラグ (data-bo)
    var why = nis.rodBlockWhy || [];
    var prDev = function (i) { return Math.abs(nis.pr[i].top - nis.pr[i].bot - bs.afdTarget) > 5 && st.powerFrac > 0.2; };
    var O = {
      // NIS
      p6: nis.p6, p10: nis.p10, p7: nis.p7,
      p6blk: nis.srBlocked, p6unblk: !nis.srBlocked,
      p10blk: nis.irPrLowBlocked, p10unblk: !nis.irPrLowBlocked,
      sr1hv: sr0.hv, sr2hv: sr1.hv, sr1hi: sr0.hv && sr0.cps >= 1e5, sr2hi: sr1.hv && sr1.cps >= 1e5,
      ir1hi: ir0.amp >= 2.5e-4, ir2hi: ir1.amp >= 2.5e-4,
      pr1dev: prDev(0), pr2dev: prDev(1), pr3dev: prDev(2), pr4dev: prDev(3),
      ct1: nis.countTime === 1, ct10: nis.countTime === 10, ct100: nis.countTime === 100,
      suOn: nis.suOn, suOff: !nis.suOn, suHold: !!(nis.hold && nis.hold.active),
      suAuto: nis.p10 && !nis.rodBlock,
      rodBlk: nis.rodBlock,
      wC1: why.indexOf('C-1_IR_HI') >= 0, wC2: why.indexOf('C-2_PR_HI') >= 0,
      wC5: why.indexOf('C-5_TURB_LO') >= 0, wSur: why.indexOf('SUR_HI') >= 0, wPer: why.indexOf('PERIOD_SHORT') >= 0,
      // Core & CVCS & PRT
      bkS: bs.selBank === 'S', bkA: bs.selBank === 'A', bkB: bs.selBank === 'B', bkC: bs.selBank === 'C', bkD: bs.selBank === 'D',
      or45: cv.orifice === 45, or75: cv.orifice === 75, or120: cv.orifice === 120,
      dem0u: cv.demin[0].use, dem0r: cv.demin[0].regen > 0,
      dem1u: cv.demin[1].use, dem1r: cv.demin[1].regen > 0,
      sealBad: !!bs.broken.seal, sealHot: cv.sealTempC > 90,
      porvO: porvP > 0.99, porvC: porvP < 0.01, siBlk: !!st.siBlock, siUnblk: !st.siBlock,
      // Feed
      dwOn: bs.dw.run, dwOff: !bs.dw.run, dwRg: bs.dw.regen > 0,
      mu1On: bs.mu[0].run, mu1Off: !bs.mu[0].run, mu2On: bs.mu[1].run, mu2Off: !bs.mu[1].run,
      hwA: bs.hw.auto, hwM: !bs.hw.auto,
      cp1On: bs.cp[0].run, cp1Off: !bs.cp[0].run, cp2On: bs.cp[1].run, cp2Off: !bs.cp[1].run, cp3On: bs.cp[2].run, cp3Off: !bs.cp[2].run,
      pol0u: bs.pol[0].use, pol0r: bs.pol[0].regen > 0, pol1u: bs.pol[1].use, pol1r: bs.pol[1].regen > 0,
      lphOn: bs.lphOn, lphOff: !bs.lphOn, hphOn: bs.hphOn, hphOff: !bs.hphOn,
      mfwAOn: mfwAOn, mfwAOff: !mfwAOn, mfwBOn: mfwBOn, mfwBOff: !mfwBOn,
      smfpOn: bs.mfwStartPump, smfpOff: !bs.mfwStartPump,
      lvl1: bs.lvlMode.oneElem, lvl3: !bs.lvlMode.oneElem,
      fvSt: !bs.lvlMode.mainValve, fvMn: bs.lvlMode.mainValve,
      sgbdO: bs.sgbd.open, sgbdC: !bs.sgbd.open,
      // Turbine
      lubeOn: tb.lube, lubeOff: !tb.lube, ehcOn: tb.ehc, ehcOff: !tb.ehc,
      drnO: tb.drainOpen, drnC: !tb.drainOpen, auxO: tb.auxSt, auxC: !tb.auxSt,
      glOn: tb.gland, glOff: !tb.gland, tgOn: tb.tgear, tgOff: !tb.tgear,
      msrOn: tb.msrOn, msrOff: !tb.msrOn,
      h600: tb.hold === 600, h1200: tb.hold === 1200, h1800: tb.hold === 1800,
      r1: tb.rate === 1, r2: tb.rate === 2, r3: tb.rate === 3,
      tgTrip: !!st.turbineTripped,
      avrOn: tb.avrOn, avrOff: !tb.avrOn, brkOn: tb.brk, brkOff: !tb.brk,
      cw1On: cd.cw[0].run, cw1Off: !cd.cw[0].run, cw2On: cd.cw[1].run, cw2Off: !cd.cw[1].run, cw3On: cd.cw[2].run, cw3Off: !cd.cw[2].run,
      vpOn: cd.vp, vpOff: !cd.vp, vbO: cd.vbOpen, vbC: !cd.vbOpen,
      dmpT: bs.dump.mode === 'tavg', dmpP: bs.dump.mode === 'press', dmpM: bs.dump.mode === 'man',
      // Safety
      sRwst: !sf.recircMode, sSump: sf.recircMode,
      accO: sf.accIsoOpen, accC: !sf.accIsoOpen,
      ccw1On: sf.ccw[0].run, ccw1Off: !sf.ccw[0].run, ccw2On: sf.ccw[1].run, ccw2Off: !sf.ccw[1].run,
      sw1On: sf.sw[0].run, sw1Off: !sf.sw[0].run, sw2On: sf.sw[1].run, sw2Off: !sf.sw[1].run,
      edg1On: sf.edg[0].run, edg1Off: !sf.edg[0].run, edg1brk: sf.edg[0].brk,
      edg2On: sf.edg[1].run, edg2Off: !sf.edg[1].run, edg2brk: sf.edg[1].brk,
      siRun: !!st.siCmd, siOff: !st.siCmd,
      rhrRun: !!st.rhrCmd, rhrOff: !st.rhrCmd,
      cvsRun: !!st.cvsCmd, cvsOff: !st.cvsCmd,
      loopOk: !sf.loopLost, loopLost: !!sf.loopLost,
      busAOk: !sf.loopLost || sf.edg[0].brk, busBOk: !sf.loopLost || sf.edg[1].brk,
      // Aux
      hepaO: !!vt.damperOpen, hepaC: !vt.damperOpen,
      h2On: !!vt.h2Recomb, h2Off: !vt.h2Recomb,
      malOn: !!bs.malfunctions, malOff: !bs.malfunctions
    };
    // 高高=原子炉トリップ(P-10 で低設定を阻止するまでは 25 %)、高=C-2 引抜阻止(103 %)
    PPPrLamps.set(O, nis.pr.map(function (c) { return c.pct; }), 103, nis.irPrLowBlocked ? 118 : 25, st.scramActive);
    nis.pr.forEach(function (c, i) { O['pl' + i + 'h'] = !!c.hh; });
    Object.keys(bs.byp).forEach(function (k) {
      O['byp_' + k + '_on'] = !!bs.byp[k];
      O['byp_' + k + '_off'] = !bs.byp[k];
    });
    $$('[data-bo]', viewEl).forEach(function (el) {
      var k = el.dataset.bo;
      if (k in O) el.classList.toggle('on', !!O[k]);
    });

    // タブ固有の高度描画
    if (PPBoard4.seen('view-nis')) {
      drawInvMChart(bs);
      drawTrend($('#trendNisC'), [
        { get: function (p) { return p.nisIr; }, lo: -11, hi: -3, dec: 0, unit: 'lgA', color: '#b8321f' },
        { get: function (p) { return p.nisSr; }, lo: 0, hi: 6, dec: 0, unit: 'lg cps', color: '#27407e' },
        { get: function (p) { return p.nisPr; }, lo: 0, hi: 120, dec: 0, unit: '%', color: '#2d7a36' }
      ]);
    }
    if (PPBoard4.seen('view-core')) {
      drawAfdChart(bs);
      var ltb = $('#loopTblBody');
      if (ltb) {
        PPPut.tbl(ltb, ['', 'numv', 'numv', 'numv', 'numv', 'numv'], bs.loops.map(function (lp, i) {
          return ['Loop ' + (i + 1), [lp.flowFrac * 100, 0], [lp.tHotC, 1], [lp.tColdC, 1], [lp.dT, 1], [lp.sgLevelPct, 0]];
        }));
      }
    }
    if (PPBoard4.seen('view-turb')) {
      if (global.PwrTurbMimic) PwrTurbMimic.update(bs);
      if (global.PPDial) {
        PPDial.set('dGenHz', tb.genHz);
        PPDial.set('dGenKv', tb.genKv);
        PPDial.set('dGenMW', st.electricMW);
      }
      var nd = $('#syncNeedle');
      if (nd) {
        var ph = tb.brk ? 0 : tb.phase;
        nd.setAttribute('transform', 'rotate(' + ph.toFixed(1) + ' 50 50)');
      }
      drawTrend($('#trendTurbC'), [
        { get: function (p) { return p.vac; }, lo: 0, hi: 100,  dec: 0, unit: 'kPa',  color: '#27407e' },
        { get: function (p) { return p.vib; }, lo: 0, hi: 10,   dec: 1, unit: 'mm/s', color: '#2d7a36' }
      ]);
    }
    if (PPBoard4.seen('view-safe')) {
      drawTrend($('#trendSafeC'), [
        { get: function (p) { return p.sump; }, lo: 0,  hi: 100, dec: 0, unit: 'SP%', color: '#6a3d9a' },
        { get: function (p) { return p.cvP; },  lo: 80, hi: 400, dec: 0, unit: 'kPa', color: '#b8321f' }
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
    hist = []; afdTrail = []; lastHistT = -99; lastAfdT = -99;
    selRep = null; selEq = null;
    var rws = $('#rewSel'); if (rws) rws._cnt = -1;
  }

  global.PwrPreviewUI = { render: render, reset: reset, showNotice: showNotice, buildOnce: buildOnce };
})(window);
