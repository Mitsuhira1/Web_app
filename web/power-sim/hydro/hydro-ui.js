/*
 * power-sim / 10号機 揚水式水力 奥多々良木型 1,932MW — 6タブ拡張 UI ドライバ (見本用)
 * 1〜3・8号機と完全同一の描画品質:
 *  - 多軸目盛付き記録紙 (drawTrend)
 *  - 揚水水路・上部サージタンク模式板 (HydroWaterMimic) & ポンプ水車効率/ラフ領域丘陵図
 *  - 6台ポンプ水車 (1〜4号定速303MW + 5・6号可変速DFIM 360MW) 個別制御・PPSMA 揚水入力設定器
 *  - 地下発電所共通補機 (OPU 4.0MPa / 空気0.72MPa / 冷却水 / 湧水排水サンプ / ブラックスタートEDG)
 *  - 500kV GIS 開閉所 (丸計器 60Hz/500kV/2000MW ・ 同期検定器 ・ ピストル遮断器×2 ・ 10連インターロック)
 *  - 全号機共通 現場報告 (61-01 固定12行 + 61-11 機器状態マトリクス 2×5 = 10設備)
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
  var hist = [], hillTrail = [], lastHistT = -99;
  var selRep = null, selEq = null;
  var repRows = null, repWins = {};
  var noticeTimer = null, built = false, lastBs = null;
  var lastMsgT = -1;

  var AUX_TRENDS = [
    { k: 'mw',     label: '合計出力',   color: '#b8321f', get: function (p) { return p.mw; },     lo: -2000, hi: 2000, dec: 0, unit: 'MW' },
    { k: 'flow',   label: '全流量',     color: '#27407e', get: function (p) { return p.flow; },   lo: -600,  hi: 650,  dec: 0, unit: 'm³/s' },
    { k: 'netH',   label: '有効落差',   color: '#2d7a36', get: function (p) { return p.netH; },   lo: 300,   hi: 430,  dec: 0, unit: 'm' },
    { k: 'surgeL', label: 'サージ水位', color: '#8a5a14', get: function (p) { return p.surgeL; }, lo: -26,   hi: 26,   dec: 1, unit: 'm' },
    { k: 'surgeH', label: '水撃水頭',   color: '#b8255f', get: function (p) { return p.surgeH; }, lo: -150,  hi: 150,  dec: 0, unit: 'm' },
    { k: 'upPct',  label: '上池貯水率', color: '#1b6d85', get: function (p) { return p.upPct; },  lo: 0,     hi: 100,  dec: 0, unit: '%' },
    { k: 'loPct',  label: '下池貯水率', color: '#4a5568', get: function (p) { return p.loPct; },  lo: 0,     hi: 100,  dec: 0, unit: '%' },
    { k: 'rackDp', label: '除塵差圧',   color: '#7a4b1e', get: function (p) { return p.rackDp; }, lo: 0,     hi: 20,   dec: 1, unit: 'kPa' },
    { k: 'opuP',   label: 'OPU圧油',    color: '#6a3d9a', get: function (p) { return p.opuP; },   lo: 1.0,   hi: 4.5,  dec: 1, unit: 'MPa' },
    { k: 'maxBrg', label: '軸受最大',   color: '#c46a10', get: function (p) { return p.maxBrg; }, lo: 0,     hi: 110,  dec: 0, unit: '℃' },
    { k: 'sumpL',  label: 'サンプ水位', color: '#1b7a7a', get: function (p) { return p.sumpL; },  lo: 0,     hi: 100,  dec: 0, unit: '%' },
    { k: 'rpm',    label: '回転速度',   color: '#1e6b52', get: function (p) { return p.rpm; },    lo: 0,     hi: 540,  dec: 0, unit: 'rpm' }
  ];
  var auxTrendOn = { mw: true, netH: true, surgeL: true, upPct: true };

  function showNotice(msg) {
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

  // ---- フランシス形ポンプ水車 効率曲線・ラフ領域 運転点図 ----
  function drawHillChart(bs) {
    var cv = $('#hillChart'); if (!cv) return;
    var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#f1ecd9'; ctx.fillRect(0, 0, W, H);
    var pl = 34 * k, pr = 10 * k, pt = 14 * k, pb = 22 * k;
    var pw = W - pl - pr, ph = H - pt - pb;
    var xOf = function (q) { return pl + clamp(q, 0, 1.3) / 1.3 * pw; };
    var yOf = function (e) { return pt + (1 - clamp(e - 30, 0, 70) / 70) * ph; };

    ctx.font = (9.5 * k) + "px 'Power Panel Meiban','Power Panel Maru',monospace";
    ctx.fillStyle = '#2a2b27';
    [0, 0.25, 0.5, 0.75, 1.0, 1.25].forEach(function (q) {
      var x = xOf(q);
      ctx.strokeStyle = q === 1.0 ? '#8a7f63' : '#d2c7a9'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, pt); ctx.lineTo(x, pt + ph); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(q.toFixed(2), x, H - 6 * k);
    });
    [30, 50, 70, 90, 100].forEach(function (e) {
      var y = yOf(e);
      ctx.strokeStyle = e === 90 ? '#8a7f63' : '#d2c7a9'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(pl + pw, y); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(e + '%', pl - 4 * k, y + 3 * k);
    });

    // 部分負荷ラフ領域 (q/qBEP = 0.44..0.66)
    ctx.fillStyle = 'rgba(205, 130, 18, 0.24)';
    ctx.fillRect(xOf(0.44), pt, xOf(0.66) - xOf(0.44), ph);
    ctx.strokeStyle = '#a66d0c'; ctx.lineWidth = 1.2 * k; ctx.setLineDash([4 * k, 3 * k]);
    ctx.strokeRect(xOf(0.44), pt, xOf(0.66) - xOf(0.44), ph);
    ctx.setLineDash([]);
    ctx.fillStyle = '#7a4d04'; ctx.textAlign = 'center';
    ctx.fillText('ラフ領域', xOf(0.55), pt + 12 * k);

    // 設計落差 効率曲線 (PowerPlantSimHydro.helpers.turbineEta / pumpEta)
    var HLP = global.PowerPlantSimHydro && global.PowerPlantSimHydro.helpers;
    if (HLP && HLP.turbineEta) {
      ctx.strokeStyle = '#27407e'; ctx.lineWidth = 1.6 * k; ctx.beginPath();
      for (var q = 0.05; q <= 1.25; q += 0.02) {
        var etaT = HLP.turbineEta(q, 1.0, 1.0) * 100;
        var xx = xOf(q), yy = yOf(etaT);
        q <= 0.06 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
      }
      ctx.stroke();
      ctx.strokeStyle = '#2d7a36'; ctx.lineWidth = 1.3 * k; ctx.setLineDash([4 * k, 3 * k]); ctx.beginPath();
      for (var qp = 0.35; qp <= 1.20; qp += 0.02) {
        var etaP = HLP.pumpEta(qp) * 100;
        var xp = xOf(qp), yp = yOf(etaP);
        qp <= 0.36 ? ctx.moveTo(xp, yp) : ctx.lineTo(xp, yp);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }

    // BEP 点
    ctx.fillStyle = '#27407e'; ctx.textAlign = 'left';
    ctx.fillText('BEP', xOf(1.02), yOf(92));

    // 運転軌跡 + 現在運転点
    if (hillTrail.length > 1) {
      ctx.strokeStyle = 'rgba(184, 50, 31, 0.72)'; ctx.lineWidth = 1.4 * k;
      ctx.beginPath();
      hillTrail.forEach(function (pt0, i) {
        var xx = xOf(pt0.q), yy = yOf(pt0.e);
        i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      });
      ctx.stroke();
    }
    var st = bs.core, P = global.PowerPlantSimHydro && global.PowerPlantSimHydro.PLANT;
    var qBase = st.mode === 'pump' ? ((P ? P.qPumpRatedTotalM3s : 485) / 6) : ((P ? P.qGenRatedTotalM3s : 594) / 6);
    var qNow = st.unitsWater > 0.05 ? (Math.abs(st.flowM3s) / st.unitsWater / qBase) : 0;
    var eNow = (st.turbineEta || 0) * 100;
    if (eNow >= 28 && qNow > 0.02) {
      ctx.fillStyle = st.roughZoneIndex >= 0.5 ? '#c22e14' : '#141614';
      ctx.beginPath(); ctx.arc(xOf(qNow), yOf(eNow), 4.2 * k, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4 * k; ctx.stroke();
    }
    ctx.strokeStyle = '#5d574a'; ctx.lineWidth = k; ctx.strokeRect(pl, pt, pw, ph);
  }

  var SAVE_KEY = 'pps_hydro_slot_';
  function refreshSaveSlots() {
    var box = $('#saveSlots'); if (!box) return;
    box.innerHTML = '';
    for (var i = 0; i < 5; i++) {
      var raw = null;
      try { raw = localStorage.getItem(SAVE_KEY + i); } catch (e) {}
      var meta = '空き';
      if (raw) { try { var o = JSON.parse(raw); meta = o.meta || '保存済'; } catch (e) { meta = '保存済'; } }
      var div = document.createElement('div');
      div.className = 'saveslot';
      div.innerHTML = '<span class="sn">枠 ' + (i + 1) + '</span><span class="st">' + meta + '</span>'
        + '<div class="sbtns"><button class="nosq" data-save="' + i + '">保存</button><button class="nosq" data-load="' + i + '">読込</button></div>';
      box.appendChild(div);
    }
  }

  function buildOnce() {
    if (built) return;
    built = true;
    var B = global.HydroBOP;

    // 1. 6台ポンプ水車 個別制御行 (#unitCtlBody)
    var ub = $('#unitCtlBody');
    if (ub && B && B.UNIT_SPECS) {
      ub.innerHTML = B.UNIT_SPECS.map(function (sp) {
        var k = sp.id;
        return '<tr>'
          + '<td class="uid">' + k + '号<span class="ubadge' + (sp.adjustable ? ' var' : '') + '">' + (sp.adjustable ? 'DFIM' : '定速') + '</span></td>'
          + '<td><span class="bg"><button class="nosq" data-bact="unit-' + k + '-byp-open" data-bo="u' + k + '_bypO">開</button>'
          + '<button class="nosq" data-bact="unit-' + k + '-byp-close" data-bo="u' + k + '_bypC">閉</button></span></td>'
          + '<td><span class="bg"><button class="nosq" data-bact="unit-' + k + '-iv-open" data-bo="u' + k + '_ivO">開</button>'
          + '<button class="nosq" data-bact="unit-' + k + '-iv-close" data-bo="u' + k + '_ivC">閉</button></span></td>'
          + '<td><span class="bg"><button class="nosq" data-bact="unit-' + k + '-air-on" data-bo="u' + k + '_airO">入</button>'
          + '<button class="nosq" data-bact="unit-' + k + '-air-off" data-bo="u' + k + '_airC">切</button></span></td>'
          + '<td><span class="bg"><button class="nosq" data-bact="unit-' + k + '-gen" data-bo="u' + k + '_gen">発</button>'
          + '<button class="nosq" data-bact="unit-' + k + '-pump" data-bo="u' + k + '_pmp">揚</button>'
          + '<button class="nosq" data-bact="unit-' + k + '-condenser" data-bo="u' + k + '_cnd">調</button>'
          + '<button class="nosq" data-bact="unit-' + k + '-stop" data-bo="u' + k + '_stp">停</button></span></td>'
          + '<td class="numv" data-bv="u' + k + '_st">停止</td>'
          + '</tr>';
      }).join('');
    }

    // 2. インターロック盤 (65-01: 10連ロータリー切替 5×2)
    var ig = $('#ilkGrid');
    if (ig && B && B.BYP_DEF) {
      ig.innerHTML = B.BYP_DEF.map(function (d) {
        return '<div><span class="pps-npl">' + d.ja + '<small>' + d.sub + '</small></span>'
          + '<span class="brow b2"><button data-bact="byp-' + d.k + '-off" data-bo="byp_' + d.k + '_off">使用</button>'
          + '<button data-bact="byp-' + d.k + '-on" data-bo="byp_' + d.k + '_on">除外</button></span></div>';
      }).join('');
    }

    // 3. 全号機共通 現場報告 (61-01) & 修理・交換 (61-11: 10設備 2×5)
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

    // 4. 12ch 自由選択記録計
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

    // 5. 500kV GIS 丸計器 & 同期検定器 (42-01: 60Hz / 500kV / 2000MW)
    if (global.PPDial) {
      if ($('#dHydHz')) PPDial.fill('dHydHz', { min: 56, max: 64, major: 2, minor: 4, unit: 'Hz', digits: 0 });
      if ($('#dHydKv')) PPDial.fill('dHydKv', { min: 0, max: 600, major: 100, minor: 5, unit: 'kV', digits: 0 });
      if ($('#dHydMW')) PPDial.fill('dHydMW', { min: 0, max: 2000, major: 500, minor: 5, unit: 'MW', digits: 0 });
      if ($('#syncSvg')) PPDial.syncFill('syncSvg', 'syncNeedle');
    }

    // 6. PPCtl 自動部品化 (ロータリー切替・カバー付全機緊急停止・500kVピストル遮断器×2)
    if (global.PPCtl) {
      var A = function (a) { return '[data-bact="' + a + '"]'; };
      var sels = [
        [A('inflow-2'), A('inflow-5'), A('inflow-25')],
        [A('spill-auto'), A('spill-man')],
        [A('start-sfc'), A('start-b2b')],
        [A('sump-auto'), A('sump-man')],
        [A('afc-on'), A('afc-off')],
        [A('tariff-peak'), A('tariff-mid'), A('tariff-offpeak')]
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
      var eStop = $('#view-units ' + A('emer-trip'));
      if (eStop) PPCtl.guard(eStop, { label: '全機 緊急停止' });

      var l1o = $('#view-grid ' + A('line-1-open')), l1c = $('#view-grid ' + A('line-1-close'));
      if (l1o && l1c) PPCtl.pistol(l1o, l1c, { offLabel: '開放', onLabel: '投入', poll: true, isOn: function () { return !!(global.__hydroBop && global.__hydroBop.grid.line1Closed); } });
      var l2o = $('#view-grid ' + A('line-2-open')), l2c = $('#view-grid ' + A('line-2-close'));
      if (l2o && l2c) PPCtl.pistol(l2o, l2c, { offLabel: '開放', onLabel: '投入', poll: true, isOn: function () { return !!(global.__hydroBop && global.__hydroBop.grid.line2Closed); } });
    }

    // 7. 保存・読込モーダル & 巻き戻し
    refreshSaveSlots();
    var sm = $('#saveModal'), sb = $('#saveOpenBtn'), sc = $('#saveCloseBtn');
    if (sb && sm) sb.addEventListener('click', function () { refreshSaveSlots(); sm.classList.add('act'); });
    if (sc && sm) sc.addEventListener('click', function () { sm.classList.remove('act'); });
    if (sm) sm.addEventListener('click', function (e) { if (e.target === sm) sm.classList.remove('act'); });

    document.addEventListener('click', function (e) {
      var bop = global.__hydroBop; if (!bop) return;
      var sv = e.target.closest && e.target.closest('[data-save]');
      if (sv) {
        var slot = +sv.dataset.save, st = bop.getState();
        var pw = st.core.mode === 'pump' ? -st.core.pumpInputMW : st.core.grossMW;
        var payload = { meta: fmtClock(st.t) + ' ' + Math.round(pw) + 'MW', data: bop.serialize() };
        try { localStorage.setItem(SAVE_KEY + slot, JSON.stringify(payload)); } catch (err) {}
        refreshSaveSlots(); showNotice('枠 ' + (slot + 1) + ' へ保存しました'); return;
      }
      var ld = e.target.closest && e.target.closest('[data-load]');
      if (ld) {
        var lslot = +ld.dataset.load, raw = null;
        try { raw = localStorage.getItem(SAVE_KEY + lslot); } catch (err) {}
        if (!raw) { showNotice('枠 ' + (lslot + 1) + ' は空きです'); return; }
        var obj = JSON.parse(raw);
        if (bop.restore(obj.data)) {
          hist = []; hillTrail = []; lastHistT = -99;
          if (sm) sm.classList.remove('act');
          showNotice('枠 ' + (lslot + 1) + ' を読込完了');
          if (global.__hydroRenderNow) global.__hydroRenderNow();
        }
        return;
      }
      var ru = e.target.closest && e.target.closest('[data-repeq]');
      if (ru) {
        selEq = ru.dataset.repeq; selRep = -1;
        bop.act('rep-open-' + selEq);
        if (global.__hydroRenderNow) global.__hydroRenderNow();
        return;
      }
      var el = e.target.closest && e.target.closest('[data-bact]');
      if (!el || el.classList.contains('nogo')) return;
      var act = el.dataset.bact;
      if (act === 'ack-hist') { var ab = $('#ackBtn'); if (ab) ab.click(); return; }
      if (act === 'spill-man') { bop.waterway.spillwayAuto = false; if (global.__hydroRenderNow) global.__hydroRenderNow(); return; }
      var res = bop.act(act);
      if (typeof res === 'string') showNotice(res);
      if (global.__hydroRenderNow) global.__hydroRenderNow();
    });

    var rw = $('#btnRewind');
    if (rw) rw.addEventListener('click', function () {
      var bop = global.__hydroBop, sel = $('#rewSel');
      if (!bop || !sel || sel.value === '') return;
      var d = bop._hist.getSnapData(+sel.value);
      if (!d) return;
      if (bop.restore(d)) {
        hist = []; hillTrail = []; lastHistT = -99;
        showNotice('自動記録時点へ巻き戻しました');
        if (global.__hydroRenderNow) global.__hydroRenderNow();
      }
    });
  }

  function renderMaintenance(bs) {
    var B = global.HydroBOP;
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
    var st = bs.core, ww = bs.waterway, us = bs.units, aux = bs.aux, gr = bs.grid;
    var P = global.PowerPlantSimHydro && global.PowerPlantSimHydro.PLANT;
    var upM = st.upperVolumeM3 / (P ? P.upperAreaM2 : 621000);
    var loM = st.lowerVolumeM3 / (P ? P.lowerAreaM2 : 668000);
    var pw = st.mode === 'pump' ? -st.pumpInputMW : st.grossMW;
    var maxBrg = 0, maxGBrg = 0, brkCnt = 0;
    us.forEach(function (u) {
      if (u.thrustBrgC > maxBrg) maxBrg = u.thrustBrgC;
      if (u.guideBrgC > maxGBrg) maxGBrg = u.guideBrgC;
      if (u.brakeOn) brkCnt++;
    });
    var cav = st.cavitation || { sigmaReq: 0, sigmaPlant: 0, margin: 2.5 };
    var rtPct = st.roundTripEfficiency != null ? (st.roundTripEfficiency * 100) : 0;
    var genHz = st.synchronized ? gr.gridHz : (st.speedRpm / 360 * 60);
    // 計算の中から出た知らせ(保護停止・振動の増大など)
    var ms = bs.msgs || [], mL = ms[ms.length - 1];
    if (mL && mL.t > lastMsgT) { if (lastMsgT >= 0 && !/^インターロック /.test(mL.text)) showNotice(mL.text); lastMsgT = mL.t; }

    if (hist.length === 0 || st.t - lastHistT >= 2) {
      lastHistT = st.t;
      hist.push({
        t: st.t, mw: pw, pmpMW: st.pumpInputMW, flow: st.flowM3s,
        netH: st.netHeadM, surgeL: ww.surgeLevelM, surgeH: st.surgeHeadM,
        pressP: ww.penstocks[0] ? ww.penstocks[0].pressMPa : 0,
        upPct: st.upperLevelFrac * 100, loPct: st.lowerLevelFrac * 100,
        rackDp: ww.trashRackDpKPa, opuP: aux.opu.pressMPa, airP: aux.air.pressMPa,
        cwT: aux.cw.tempC, sumpL: aux.sump.levelPct,
        maxBrg: maxBrg, maxGBrg: maxGBrg, rpm: st.speedRpm, gv: st.guideVane * 100,
        slip5: us[4].dfimSlipPct, slip6: us[5].dfimSlipPct,
        eta: (st.turbineEta || 0) * 100, rough: (st.roughZoneIndex || 0) * 100
      });
      if (hist.length > 620) hist.shift();
      var qBase = st.mode === 'pump' ? ((P ? P.qPumpRatedTotalM3s : 485) / 6) : ((P ? P.qGenRatedTotalM3s : 594) / 6);
      var qNow = st.unitsWater > 0.05 ? (Math.abs(st.flowM3s) / st.unitsWater / qBase) : 0;
      if (qNow > 0.02 && st.turbineEta > 0.25) {
        hillTrail.push({ q: qNow, e: st.turbineEta * 100 });
        if (hillTrail.length > 120) hillTrail.shift();
      }
    }

    if (activeView === 'main' || activeView === 'dia') return;
    var viewEl = $('#view-' + activeView);
    if (!viewEl) return;

    var B = global.HydroBOP;
    var rateK = (B && B.TARIFF_KYEN && B.TARIFF_KYEN[gr.tariff]) || 13.0;
    var linesN = (gr.line1Closed ? 1 : 0) + (gr.line2Closed ? 1 : 0);
    var busKv = (gr.loopLost || linesN === 0) ? 0 : 500;   // 500kV 母線。負荷遮断の後は主機からも切れている
    var modeMap = { gen: '発電', pump: '揚水', condenser: '調相', stop: '停止' };

    var V = {
      // Waterway
      upM: fmt(upM, 1), upPct: fmt(st.upperLevelFrac * 100, 1), spillPct: fmt(ww.spillwayPct, 0),
      inflow: fmt(ww.inflowM3s, 1), upVol: fmt(st.upperVolumeM3 / 1e6, 2),
      rackDp: fmt(ww.trashRackDpKPa, 2), loM: fmt(loM, 1), loPct: fmt(st.lowerLevelFrac * 100, 1),
      rackT: fmt(ww.rackCleanTimer, 0), volRes: fmt(Math.abs(st.volumeResidualM3 || 0), 1),
      surgeL: sgn(ww.surgeLevelM, 1), surgeH: sgn(st.surgeHeadM, 1),
      netH: fmt(st.netHeadM, 1), lossH: fmt(st.headLossM, 1),
      waveA: fmt(st.waveSpeedMs || 1080, 0), waveTr: fmt(st.waveRoundTripS || 1.2, 2),
      surgeV: sgn(ww.surgeVelMs, 2), surgePk: fmt(st.surgePeakM || 0, 1),
      ps1P: fmt(ww.penstocks[0].pressMPa, 2), ps2P: fmt(ww.penstocks[1].pressMPa, 2), ps3P: fmt(ww.penstocks[2].pressMPa, 2),
      cavM: fmt(Math.min(cav.margin, 9.99), 2), roughPct: fmt((st.roughZoneIndex || 0) * 100, 0),
      tEta: fmt((st.turbineEta || 0) * 100, 1),
      sigP: fmt(cav.sigmaPlant || 0, 3), sigR: fmt(cav.sigmaReq || 0, 3),
      pEff: fmt((st.plantEfficiency || 0) * 100, 1), rtEff: st.roundTripEfficiency != null ? fmt(rtPct, 1) : '---',
      // Units / DFIM
      u5Set: fmt(us[4].dfimPumpSetMW, 0), u5Slip: sgn(us[4].dfimSlipPct, 1),
      u6Set: fmt(us[5].dfimPumpSetMW, 0), u6Slip: sgn(us[5].dfimSlipPct, 1),
      brg1: fmt(us[0].thrustBrgC, 0), brg2: fmt(us[1].thrustBrgC, 0), brg3: fmt(us[2].thrustBrgC, 0),
      brg4: fmt(us[3].thrustBrgC, 0), brg5: fmt(us[4].thrustBrgC, 0), brg6: fmt(us[5].thrustBrgC, 0),
      rpm: fmt(st.speedRpm, 0), gvPct: fmt(st.guideVane * 100, 0),
      cwT: fmt(aux.cw.tempC, 1), sealF: fmt(us[0].sealWaterLpm, 0),
      rotDir: st.rotDir < 0 ? '揚水逆転' : '発電正転',
      syncSt: st.synchronized ? '並列中' : (st.isolated ? '孤立運転' : '解列'),
      brkCnt: String(brkCnt),
      seqSt: st.starting || (st.mode === 'standby' ? '待機' : '定常'),
      // Grid / Aux
      opuP: fmt(aux.opu.pressMPa, 2), airP: fmt(aux.air.pressMPa, 2),
      sumpL: fmt(aux.sump.levelPct, 0),
      edgRpm: fmt(aux.edg.rpm, 0), edgLoad: fmt(aux.edg.loadPct, 0),
      gridHz: fmt(genHz, 2), busKv: fmt(busKv, 0), totMW: fmt(Math.abs(pw), 0),
      tariffR: fmt(rateK, 1), netFlowMW: sgn(pw, 0),
      arbKY: sgn(gr.arbProfitKYen, 0),
      eGen: fmt(st.energyGenMWh || 0, 1), ePmp: fmt(st.energyPumpMWh || 0, 1),
      // Money (円 = 千円 × 1000)
      mSales: fmt(bs.money.sales * 1000, 0), mBuy: fmt(bs.money.fuel * 1000, 0),
      mAux: fmt(bs.money.chem * 1000, 0), mRep: fmt(bs.money.repair * 1000, 0), mBal: fmt(bs.money.bal * 1000, 0)
    };
    us.forEach(function (u) { V['u' + u.id + '_st'] = modeMap[u.mode] || u.mode; });
    $$('[data-bv]', viewEl).forEach(function (el) { var k = el.dataset.bv; if (k in V) setTxt(el, V[k]); });

    var M = {
      upM: clamp(upM / 28 * 100, 0, 100), upPct: clamp(st.upperLevelFrac * 100, 0, 100), spillPct: clamp(ww.spillwayPct, 0, 100),
      rackDp: clamp(ww.trashRackDpKPa / 20 * 100, 0, 100), loM: clamp(loM / 26 * 100, 0, 100), loPct: clamp(st.lowerLevelFrac * 100, 0, 100),
      surgeL: clamp((ww.surgeLevelM + 26) / 52 * 100, 0, 100), surgeH: clamp((st.surgeHeadM + 150) / 300 * 100, 0, 100),
      netH: clamp((st.netHeadM - 300) / 130 * 100, 0, 100), lossH: clamp(st.headLossM / 30 * 100, 0, 100),
      ps1P: clamp(ww.penstocks[0].pressMPa / 7.5 * 100, 0, 100), ps2P: clamp(ww.penstocks[1].pressMPa / 7.5 * 100, 0, 100), ps3P: clamp(ww.penstocks[2].pressMPa / 7.5 * 100, 0, 100),
      cavM: clamp(cav.margin / 3.0 * 100, 0, 100), roughPct: clamp((st.roughZoneIndex || 0) * 100, 0, 100), tEta: clamp((st.turbineEta || 0) * 100, 0, 100),
      u5Set: clamp((us[4].dfimPumpSetMW - 240) / 120 * 100, 0, 100), u5Slip: clamp((us[4].dfimSlipPct + 8) / 16 * 100, 0, 100),
      u6Set: clamp((us[5].dfimPumpSetMW - 240) / 120 * 100, 0, 100), u6Slip: clamp((us[5].dfimSlipPct + 8) / 16 * 100, 0, 100),
      brg1: clamp(us[0].thrustBrgC / 110 * 100, 0, 100), brg2: clamp(us[1].thrustBrgC / 110 * 100, 0, 100),
      brg3: clamp(us[2].thrustBrgC / 110 * 100, 0, 100), brg4: clamp(us[3].thrustBrgC / 110 * 100, 0, 100),
      brg5: clamp(us[4].thrustBrgC / 110 * 100, 0, 100), brg6: clamp(us[5].thrustBrgC / 110 * 100, 0, 100),
      rpm: clamp(st.speedRpm / 540 * 100, 0, 100), gvPct: clamp(st.guideVane * 100, 0, 100),
      cwT: clamp((aux.cw.tempC - 10) / 55 * 100, 0, 100), sealF: clamp(us[0].sealWaterLpm / 60 * 100, 0, 100),
      opuP: clamp((aux.opu.pressMPa - 1.0) / 3.5 * 100, 0, 100), airP: clamp((aux.air.pressMPa - 0.1) / 0.75 * 100, 0, 100),
      sumpL: clamp(aux.sump.levelPct, 0, 100),
      rtEff: clamp(rtPct, 0, 100)
    };
    $$('[data-bm]', viewEl).forEach(function (el) { var k = el.dataset.bm; if (k in M) el.style.left = clamp(M[k], 0, 100).toFixed(1) + '%'; });

    var inf = ww.inflowM3s;
    var O = {
      igO: ww.intakeOpen, igC: !ww.intakeOpen,
      spAuto: ww.spillwayAuto, spMan: !ww.spillwayAuto,
      inf2: inf <= 3.5, inf5: inf > 3.5 && inf < 15, inf25: inf >= 15,
      rackOn: ww.rackCleanTimer > 0,
      startSfc: bs.pumpStartMethod === 'sfc', startB2b: bs.pumpStartMethod === 'b2b',
      pGen: st.mode === 'generate', pPmp: st.mode === 'pump', pStb: st.mode === 'standby',
      dfimOk: !bs.broken.dfim, sfcOk: !bs.broken.sfc,
      afcCap: !bs.broken.dfim && (us[4].mode === 'pump' || us[5].mode === 'pump'),
      phasePmp: st.mode === 'pump',
      opu1On: aux.opu.pumps[0].run, opu1Off: !aux.opu.pumps[0].run,
      opu2On: aux.opu.pumps[1].run, opu2Off: !aux.opu.pumps[1].run,
      cmp1On: aux.air.cmp[0].run, cmp1Off: !aux.air.cmp[0].run,
      cmp2On: aux.air.cmp[1].run, cmp2Off: !aux.air.cmp[1].run,
      cw1On: aux.cw.pumps[0].run, cw1Off: !aux.cw.pumps[0].run,
      cw2On: aux.cw.pumps[1].run, cw2Off: !aux.cw.pumps[1].run,
      sumpA: aux.sump.auto, sumpM: !aux.sump.auto,
      sump1On: aux.sump.pumps[0].run, sump1Off: !aux.sump.pumps[0].run,
      sump2On: aux.sump.pumps[1].run, sump2Off: !aux.sump.pumps[1].run,
      edgOn: aux.edg.run, edgOff: !aux.edg.run, edgBrk: aux.edg.brk,
      l1C: gr.line1Closed, l1O: !gr.line1Closed, l2C: gr.line2Closed, l2O: !gr.line2Closed,
      afcOn: gr.afcOn, afcOff: !gr.afcOn,
      loopOk: !gr.loopLost, loopLost: gr.loopLost,
      syncOn: !!st.synchronized,
      tPeak: gr.tariff === 'peak', tMid: gr.tariff === 'mid', tOff: gr.tariff === 'offpeak',
      malOn: bs.malfunctions, malOff: !bs.malfunctions
    };
    var pw2 = bs.auxPower !== false;   // 補機の電気が無い間は、運転にしてあっても回っていない
    [['opu', aux.opu.pumps], ['cmp', aux.air.cmp], ['cw', aux.cw.pumps], ['sump', aux.sump.pumps]].forEach(function (q) {
      q[1].forEach(function (p, i) { var r = p.run && !p.bad && pw2; O[q[0] + (i + 1) + 'On'] = r; O[q[0] + (i + 1) + 'Off'] = !r; });
    });
    var BL = { igO: ww.intakeOpen && st.gatePos < 0.999, igC: !ww.intakeOpen && st.gatePos > 0.001 };   // 動いている途中は点滅
    us.forEach(function (u) { var k = 'u' + u.id; BL[k + (u.ivOpen ? '_ivO' : '_ivC')] = u.ivMove; BL[k + (u.bypOpen ? '_bypO' : '_bypC')] = u.bypMove; });
    us.forEach(function (u) {
      var k = 'u' + u.id;
      O[k + '_bypO'] = u.bypOpen; O[k + '_bypC'] = !u.bypOpen;
      O[k + '_ivO'] = u.ivOpen; O[k + '_ivC'] = !u.ivOpen;
      O[k + '_airO'] = u.depressAir; O[k + '_airC'] = !u.depressAir;
      O[k + '_gen'] = u.mode === 'gen'; O[k + '_pmp'] = u.mode === 'pump';
      O[k + '_cnd'] = u.mode === 'condenser'; O[k + '_stp'] = u.mode === 'stop';
    });
    Object.keys(bs.byp).forEach(function (k) { O['byp_' + k + '_on'] = !!bs.byp[k]; O['byp_' + k + '_off'] = !bs.byp[k]; });
    $$('[data-bo]', viewEl).forEach(function (el) {
      var k = el.dataset.bo;
      if (!(k in O)) return;
      el.classList.toggle('on', !!O[k]);
      el.classList.toggle('blink', !!BL[k] && !!O[k]);
      if (el.classList.contains('nosq')) {
        el.classList.toggle('gn', /_gen$|_ivO$|_bypO$/.test(k) && !!O[k]);
        el.classList.toggle('bl', /_pmp$|_airO$/.test(k) && !!O[k]);
        el.classList.toggle('am', /_cnd$/.test(k) && !!O[k]);
        el.classList.toggle('rd', /_stp$/.test(k) && !!O[k]);
      }
    });

    if (activeView === 'waterway') {
      if (global.HydroWaterMimic) HydroWaterMimic.update(bs);
      var pstb = $('#psTblBody');
      if (pstb) {
        PPPut.H(pstb, ww.penstocks.map(function (ps, idx) {
          var uPair = us.filter(function (u) { return u.penstock === idx + 1 && (u.mode === 'gen' || u.mode === 'pump'); }).length;
          return '<tr><td>' + ps.id + ' (U' + (idx * 2 + 1) + '-' + (idx * 2 + 2) + ')</td>'
            + '<td class="ctr">' + (idx === 2 ? '可変速' : '定速') + '</td>'
            + '<td class="numv">' + uPair + '/2</td>'
            + '<td class="numv">' + fmt(ps.velMs, 2) + '</td>'
            + '<td class="numv">' + fmt(ps.pressMPa, 2) + '</td></tr>';
        }).join(''));
      }
      drawTrend($('#trendResC'), [
        { get: function (p) { return p.upPct; },  lo: 0,    hi: 100, dec: 0, unit: '上%', color: '#27407e' },
        { get: function (p) { return p.loPct; },  lo: 0,    hi: 100, dec: 0, unit: '下%', color: '#2d7a36' },
        { get: function (p) { return p.rackDp; }, lo: 0,    hi: 20,  dec: 1, unit: 'kPa', color: '#8a5a14' },
        { get: function (p) { return p.flow; },   lo: -600, hi: 650, dec: 0, unit: 'm³/s', color: '#b8321f' }
      ]);
      drawTrend($('#trendSurgeC'), [
        { get: function (p) { return p.surgeL; }, lo: -26,  hi: 26,  dec: 1, unit: 'SGm', color: '#b8321f' },
        { get: function (p) { return p.surgeH; }, lo: -150, hi: 150, dec: 0, unit: '撃m', color: '#27407e' },
        { get: function (p) { return p.netH; },   lo: 300,  hi: 430, dec: 0, unit: '落差', color: '#2d7a36' },
        { get: function (p) { return p.pressP; }, lo: 0,    hi: 7.5, dec: 1, unit: 'MPa', color: '#8a5a14' }
      ]);
      drawHillChart(bs);
    }

    if (activeView === 'units') {
      var utb = $('#unitSpecBody');
      if (utb) {
        PPPut.H(utb, us.map(function (u) {
          return '<tr><td>' + u.id + '号</td><td class="numv">' + u.ratedMW + '</td>'
            + '<td class="ctr">' + (modeMap[u.mode] || u.mode) + '</td>'
            + '<td class="ctr">' + (u.phaseRev === 'pump' ? '揚水' : '発電') + '</td>'
            + '<td class="ctr">' + (u.ivOpen ? '開' : '閉') + '</td>'
            + '<td class="numv">' + fmt(u.thrustBrgC, 0) + '</td>'
            + '<td class="numv">' + fmt(u.guideBrgC, 0) + '</td>'
            + '<td class="numv">' + fmt(u.sealWaterLpm, 0) + '</td>'
            + '<td class="ctr">' + (u.brakeOn ? '作' : '解') + '</td></tr>';
        }).join(''));
      }
      drawTrend($('#trendUnitC'), [
        { get: function (p) { return p.maxBrg; },  lo: 0, hi: 110, dec: 0, unit: 'ス℃', color: '#b8321f' },
        { get: function (p) { return p.maxGBrg; }, lo: 0, hi: 110, dec: 0, unit: 'ガ℃', color: '#8a5a14' },
        { get: function (p) { return p.rpm; },     lo: 0, hi: 540, dec: 0, unit: 'rpm', color: '#27407e' },
        { get: function (p) { return p.gv; },      lo: 0, hi: 100, dec: 0, unit: 'GV%', color: '#2d7a36' }
      ]);
      drawTrend($('#trendDfimC'), [
        { get: function (p) { return p.slip5; }, lo: -8,    hi: 8,    dec: 1, unit: '5%',  color: '#b8321f' },
        { get: function (p) { return p.slip6; }, lo: -8,    hi: 8,    dec: 1, unit: '6%',  color: '#27407e' },
        { get: function (p) { return p.mw; },    lo: -2000, hi: 2000, dec: 0, unit: 'MW',  color: '#2d7a36' },
        { get: function (p) { return p.pmpMW; }, lo: 0,     hi: 2000, dec: 0, unit: '揚MW', color: '#8a5a14' }
      ]);
      drawTrend($('#trendMachC'), [
        { get: function (p) { return p.mw; },    lo: -2000, hi: 2000, dec: 0, unit: 'MW',  color: '#b8321f' },
        { get: function (p) { return p.flow; },  lo: -600,  hi: 650,  dec: 0, unit: 'm³/s', color: '#27407e' },
        { get: function (p) { return p.eta; },   lo: 0,     hi: 100,  dec: 0, unit: '効%', color: '#2d7a36' },
        { get: function (p) { return p.rough; }, lo: 0,     hi: 100,  dec: 0, unit: '脈%', color: '#8a5a14' }
      ]);
    }

    if (activeView === 'grid') {
      if (global.PPDial) {
        PPDial.set('dHydHz', genHz);
        PPDial.set('dHydKv', busKv);
        PPDial.set('dHydMW', Math.abs(pw));
      }
      var nd = $('#syncNeedle');
      if (nd) nd.setAttribute('transform', 'rotate(' + (st.syncPhaseDeg || 0).toFixed(1) + ' 50 50)');
      drawTrend($('#trendAuxGridC'), [
        { get: function (p) { return p.opuP; },  lo: 1.0, hi: 4.5,  dec: 1, unit: 'OPU', color: '#b8321f' },
        { get: function (p) { return p.airP; },  lo: 0.1, hi: 0.85, dec: 2, unit: '空気', color: '#27407e' },
        { get: function (p) { return p.cwT; },   lo: 10,  hi: 65,   dec: 0, unit: 'CW℃', color: '#2d7a36' },
        { get: function (p) { return p.sumpL; }, lo: 0,   hi: 100,  dec: 0, unit: '排水', color: '#8a5a14' }
      ]);
    }

    if (activeView === 'aux') {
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
    hist = []; hillTrail = []; lastHistT = -99; lastMsgT = -1;
    selRep = null; selEq = null;
    var rws = $('#rewSel'); if (rws) rws._cnt = -1;
  }

  global.HydroPreviewUI = { render: render, reset: reset, showNotice: showNotice, buildOnce: buildOnce };
})(window);
