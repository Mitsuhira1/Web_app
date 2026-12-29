/*
 * power-sim / 9号機 GTCC M701JAC 拡張6画面 UI ドライバ (本番 gtcc/index.html 組込み)
 * 主操作盤と同じ simulator を GtccBOP で包み、主操作盤のループから step / render を受ける。
 * 2号機見本 (preview/pwr/pwr-ui.js) と同じ部品・同じ描画: 多軸目盛付き記録紙・現場報告/修理・インターロック盤・PPCtl
 * 中身は本番 js/gtcc-bop.js (GtccBOP) をそのまま動かして表示する。
 */
(function (global) {
  'use strict';
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var NF = {};
  function fmt(n, d) { d = d || 0; var f = Math.pow(10, d), v = Math.round(Number(n) * f) / f; if (v === 0) v = 0;
    var nf = NF[d] || (NF[d] = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })); return nf.format(v); }
  function fmtClock(sec) { var s = Math.max(0, Math.floor(sec || 0)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0'); }
  function setTxt(el, v) { if (el && el._last !== v) { el._last = v; el.textContent = v; } }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var TREND_SPAN = 1200;
  (window.PPRecs=window.PPRecs||{}).aux=function(){return hist};   // マルチで記録を全員でそろえる(js/multiplayer.js の recTick)
  var hist = [], lastHistT = -99, selRep = null, selEq = null, repRows = null, repWins = {}, noticeTimer = null;
  var B = global.GtccBOP, E = global.PowerPlantSimGTCC;
  var sim = null, bop = null;
  var activeView = null;
  var AUX_TRENDS = [
    { k: 'mw',   label: '合計出力',   color: '#8a5a14', get: function (p) { return p.mw; },   lo: 0, hi: 1000, unit: 'MW' },
    { k: 'gt',   label: 'GT 出力',    color: '#b8321f', get: function (p) { return p.gt; },   lo: 0, hi: 700,  unit: 'MW' },
    { k: 'stmw', label: 'ST 出力',    color: '#27407e', get: function (p) { return p.stmw; }, lo: 0, hi: 400,  unit: 'MW' },
    { k: 'tit',  label: 'TIT',        color: '#6a3d9a', get: function (p) { return p.tit; },  lo: 0, hi: 1800, unit: '℃' },
    { k: 'exh',  label: '排気温度',   color: '#c46a10', get: function (p) { return p.exh; },  lo: 0, hi: 700,  unit: '℃' },
    { k: 'hpP',  label: 'HP 圧力',    color: '#1b7a7a', get: function (p) { return p.hpP; },  lo: 0, hi: 20,   unit: 'MPa' },
    { k: 'hpL',  label: 'HP 水位',    color: '#2d7a36', get: function (p) { return p.hpL; },  lo: -300, hi: 300, unit: 'mm' },
    { k: 'nox',  label: '煙突 NOx',   color: '#4a5568', get: function (p) { return p.nox; },  lo: 0, hi: 20,   unit: 'ppm' },
    { k: 'vac',  label: '復水器真空', color: '#1b6d85', get: function (p) { return p.vac; },  lo: 0, hi: 100,  unit: 'kPa' },
    { k: 'rpm',  label: '回転数',     color: '#7a4b1e', get: function (p) { return p.rpm; },  lo: 0, hi: 3600, unit: 'rpm' },
    { k: 'dyn',  label: '燃焼振動',   color: '#b8255f', get: function (p) { return p.dyn; },  lo: 0, hi: 20,   unit: 'kPa' },
    { k: 'eta',  label: '効率',       color: '#1e6b52', get: function (p) { return p.eta; },  lo: 0, hi: 70,   unit: '%' },
    { k: 'inDp', label: 'フィルタ差圧', color: '#0f5c8a', get: function (p) { return p.inDp; }, lo: 0, hi: 4.5, dec: 1, unit: 'kPa' },
    { k: 'surge', label: 'サージ余裕', color: '#9a3412', get: function (p) { return p.surge; }, lo: 0, hi: 35, dec: 0, unit: '%' },
    { k: 'cP', label: '吐出圧力', color: '#5b7f1a', get: function (p) { return p.cP; }, lo: 0, hi: 3000, dec: 0, unit: 'kPa' },
    { k: 'air', label: '空気流量', color: '#7b5ea7', get: function (p) { return p.air; }, lo: 0, hi: 1100, dec: 0, unit: 'kg/s' },
    { k: 'blade', label: '1段動翼', color: '#a86b00', get: function (p) { return p.blade; }, lo: 0, hi: 1100, dec: 0, unit: '℃' },
    { k: 'rhT', label: '再熱温度', color: '#3a6ea5', get: function (p) { return p.rhT; }, lo: 0, hi: 650, dec: 0, unit: '℃' },
    { k: 'vib', label: '振動', color: '#c2410c', get: function (p) { return p.vib; }, lo: 0, hi: 10, dec: 1, unit: 'mm/s' }
  ];
  var auxTrendOn = { mw: true, tit: true, hpP: true, nox: true };
  function showNotice(msg) {
    if (!document.body.classList.contains('sim-mobile')) return;   // 盤の上に浮き出る文は出さない(スマホだけ今までどおり)
    var el = $('#bopNotice'); if (!el || !msg) return; el.textContent = msg; clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, 5500); }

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
    ctx.textAlign = 'left'; var lg = document.documentElement.lang; ctx.fillText(lg === 'en' ? 'min' : (lg === 'ru' ? 'мин' : '分'), 4 * k, H - 3 * k);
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
  function renderMaintenance(bs) {
    var B = global.GtccBOP;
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
          setTxt(rr.tm, fmtClock(r.t));
          setTxt(rr.eq, r.name);
          setTxt(rr.stx, r.msg);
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


  var ctlBuilt = false;
  function buildCtl() {
    if (ctlBuilt) return;
    ctlBuilt = true;
    var A = function (a) { return '[data-bact="' + a + '"]'; };
    var sels = [
      [A('igv-auto'), A('igv-dn'), A('igv-up')],
      [A('bleed-auto'), A('bleed-open'), A('bleed-closed')],
      { b: [A('dln-diffusion'), A('dln-pilot_main'), A('dln-premix')], grip: true },
      [A('scr-auto'), A('scr-man')],
      { b: [A('sss-auto'), A('sss-engage'), A('sss-disengage')], grip: true },
      [A('hold-1000'), A('hold-2100'), A('hold-3000')],
      [A('rate-1'), A('rate-2'), A('rate-3')]
    ];
    B.BYP_DEF.forEach(function (d) { sels.push([A('byp-' + d.k + '-off'), A('byp-' + d.k + '-on')]); });
    sels.forEach(function (g) {
      var opt = {};
      if (!Array.isArray(g)) { opt = g; g = g.b; }
      var btns = g.map(function (s) { return $(s); }).filter(Boolean);
      if (btns.length >= 2) PPCtl.sel(btns, opt);
    });
    var stT = $('#view-turb ' + A('st-trip')), stR = $('#view-turb ' + A('st-reset'));
    if (stT) PPCtl.guard(stT, { label: 'ST 停止' });
    if (stR) PPCtl.mate(stR, { face: '復帰' });
    var bOff = $('#view-turb ' + A('brk-open')), bOn = $('#view-turb ' + A('brk-close'));
    if (bOff && bOn) PPCtl.pistol(bOff, bOn, { offLabel: '開放', onLabel: '投入', poll: true, isOn: function () { return !!bop._tb.state.brk; } });
  }

  // ---- 一度だけ組み立てる部品 (インターロック盤・現場報告・修理窓・記録計選択・丸計器・PPCtl) ----
  var built = false;
  function buildOnce() {
    if (built) return;
    built = true;
    var ig = $('#ilkGrid');
    if (ig) {
      ig.innerHTML = B.BYP_DEF.map(function (d) {
        return '<div><span class="pps-npl">' + d.ja + '<small>' + d.sub + '</small></span>'
          + '<span class="brow b2"><button data-bact="byp-' + d.k + '-off" data-bo="byp_' + d.k + '_off">使用</button>'
          + '<button data-bact="byp-' + d.k + '-on" data-bo="byp_' + d.k + '_on">除外</button></span></div>';
      }).join('');
    }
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
        return { row: row, tm: row.querySelector('.c-tm'), eq: row.querySelector('.c-eq'),
          stx: row.querySelector('.stx'), rem: row.querySelector('.rem'), stamp: row.querySelector('.stamp') };
      });
      rbd.addEventListener('click', function (ev) {
        var tr = ev.target.closest && ev.target.closest('[data-rep]');
        if (!tr) return;
        selRep = +tr.dataset.rep; selEq = null; renderNow();
      });
    }
    var rl = $('#repList');
    if (rl) {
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
    var tp = $('#trendPick');
    if (tp) {
      tp.innerHTML = AUX_TRENDS.map(function (t) {
        return '<label><input type="checkbox" data-atrend="' + t.k + '"' + (auxTrendOn[t.k] ? ' checked' : '') + '><i style="background:' + t.color + '"></i>' + t.label + '</label>';
      }).join('');
      tp.addEventListener('change', function (e) {
        if (e.target && e.target.dataset && e.target.dataset.atrend) { auxTrendOn[e.target.dataset.atrend] = e.target.checked; renderNow(); }
      });
    }
    if (global.PPDial) {
      PPDial.fill('dGenHz', { min: 46, max: 54, major: 2, minor: 4, unit: 'Hz', digits: 0 });
      PPDial.fill('dGenKv', { min: 0, max: 25, major: 5, minor: 5, unit: 'kV', digits: 0 });
      PPDial.fill('dGenMW', { min: 0, max: 1000, major: 250, minor: 5, unit: 'MW', digits: 0 });
      PPDial.syncFill('syncSvg', 'syncNeedle');
    }
    if (global.PPSMA) {
      PPSMA.add({ id: 'nh3', kind: 'sp', dig: 'dwin num', name: 'NH3 注入弁', tag: '45-06', lo: 0, hi: 100, labels: [0, 50, 100], unit: '%', dec: 0,
        sp: function () { return bop.hrsg.scr.nh3ValvePct; }, pv: function () { return bop.hrsg.scr.nh3ValvePct; },
        dn: function () { return bop.act('scr-nh3-dn'); }, up: function () { return bop.act('scr-nh3-up'); } });
    }
    // 盤の操作部品 (つまみ等) は js/ctlsw.js が読み込まれてから作る。
    // 拡張画面を直接開いた (&view=) ときはここが ctlsw.js より先に動くので、読み込み完了を待つ。
    if (global.PPCtl) buildCtl();
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { if (global.PPCtl) buildCtl(); });
    var rw = $('#btnRewind');
    if (rw) rw.addEventListener('click', function () {
      var sel = $('#rewSel'); if (!sel || sel.value === '') return;
      var snap = bop.snapshots[+sel.value]; if (!snap) return;
      if (bop.restore(snap.data)) { hist = []; lastHistT = -99; showNotice(fmtClock(snap.t) + ' 時点へ巻き戻しました'); renderNow(); }
    });
    document.addEventListener('click', function (e) {
      var ru = e.target.closest && e.target.closest('[data-repeq]');
      if (ru) { selEq = ru.dataset.repeq; selRep = -1; bop.act('rep-open-' + selEq); renderNow(); return; }
      var el = e.target.closest && e.target.closest('[data-bact]');
      if (!el || el.classList.contains('nogo')) return;
      var act = el.dataset.bact;
      if (act === 'ack-hist') { var ab = $('#btnAlmAck'); if (ab) ab.click(); return; }
      var res = bop.act(act);
      if (typeof res === 'string') { showNotice(res); if (!document.body.classList.contains('sim-mobile')) PPPut.blocked(bop, res); }
      renderNow();
    });
  }

  // ---- 値 (data-bv: 窓の数字 / data-bm: 帯指示計の針) ----
  function values(bs) {
    var fr = function (k, on) { var x = bs.fr && bs.fr[k]; return x == null ? (on ? 1 : 0) : x; };   // 途中の割合(js/drive.js)
    var st = bs.core, gt = bs.gt, hr = bs.hrsg, scr = hr.scr, tb = bs.tb, cd = bs.cond, aux = bs.aux;
    return {
      inDp: [gt.inletDpKPa, 2], fFoul: [gt.filterFouling * 100, 0], fFoul2: [gt.filterFouling * 100, 0], tIn: [st.tInC != null ? st.tInC : st.ambTempC, 1],
      amb: [st.ambTempC, 1], rh: [st.ambRH * 100, 0], pamb: [st.ambPressureKPa, 1],
      cPout: [st.compressorExitKPa, 0], cTout: [st.compressorExitC, 0], cTout2: [st.compressorExitC, 0], pr: [st.pressureRatio, 1],
      air: [st.airFlowKgS, 0], surge: [gt.surgeMarginPct, 1], cFoul: [gt.compFoulingPct, 1], cFoul2: [gt.compFoulingPct, 1], igv: [st.igvFrac * 100, 0],
      fP: [gt.fuelPressMPa, 2], fT: [gt.fuelTempC, 0], fF: [st.fuelFlowKgS, 1], fMW: [st.fuelInputMW, 0],
      dyn: [gt.combDynKPa, 1], tit: [st.titC, 0], blade: [gt.bladeTempC, 0], exh: [st.exhaustTempC, 0],
      tca: [gt.tcaOutTempC, 0], ccwT: [aux.ccwTempC, 1], ccwT2: [aux.ccwTempC, 1], eoh: [gt.eohHours, 0], eoh2: [gt.eohHours, 0], gtEta: [st.gtEta * 100, 1],
      hpP: [st.hpSteamPressureMPa, 2], hpT: [st.hpSteamTempC, 0], hpL: [st.hpLevelMm, 0], hpF: [st.hpSteamFlowKgS * 3.6, 0],
      ipP: [st.ipSteamPressureMPa, 2], rhT: [hr.rhTempC, 0], ipL: [hr.ipLevelMm, 0], ipF: [st.ipSteamFlowKgS * 3.6, 0],
      lpP: [st.lpSteamPressureMPa, 3], lpL: [hr.lpLevelMm, 0], lpF: [st.lpSteamFlowKgS * 3.6, 0],
      fwV: [st.fwValveFrac * 100, 0], noxIn: [scr.noxInPpm, 1], noxOut: [scr.noxOutPpm, 1], co: [scr.coPpm, 1], slip: [scr.nh3SlipPpm, 2], stackT: [st.stackTempC, 0],
      lubeP: [0.15 * fr('lube', tb.lube), 2], ehcP: [11.0 * fr('ehc', tb.ehc), 1], tgRpm: [tb.rpm < 30 ? tb.rpm : 0, 0],
      gtRpm: [st.speedRpm, 0], stRpm: [bs.sss.stRpm, 0], vib: [tb.vib, 1], dexp: [tb.dexp, 1], brgT: [tb.bearingT, 0], metT: [tb.metalT, 0],
      tbRpm: [tb.rpm, 0], tbRef: [tb.rpmRef, 0], gridHz: [st.synchronized ? (st.speedRpm / 60) : 50, 2], h2P: [tb.h2PressMPa, 2],
      vac: [cd.vac, 1], hwL: [bs.hw.level, 0], cpF: [bs.cpFlowTph, 0], secCond: [bs.secCond, 2],
      dwTank: [bs.dw.tank * 100, 0], dwCap: [bs.dw.cap * 100, 0], dwCond: [bs.dw.cond, 2],
      edgRpm: [aux.edg.rpm, 0], edgLd: [aux.edg.loadPct, 0],
      cstA: [bs.cst[0] * 100, 0], cstB: [bs.cst[1] * 100, 0], pol0: [bs.pol[0].cap * 100, 0], pol1: [bs.pol[1].cap * 100, 0],
      mSales: [bs.money.sales * 1000, 0], mFuel: [bs.money.fuel * 1000, 0], mChem: [bs.money.chem * 1000, 0], mRep: [bs.money.repair * 1000, 0], mBal: [bs.money.bal * 1000, 0]
    };
  }
  function flags(bs) {
    var st = bs.core, gt = bs.gt, hr = bs.hrsg, tb = bs.tb, cd = bs.cond, aux = bs.aux, sss = bs.sss;
    var O = {
      aiOn: gt.antiIceOn, aiOff: !gt.antiIceOn, fgOn: gt.foggingOn, fgOff: !gt.foggingOn,
      igvA: !st.igvManual, blA: gt.bleedMode === 'auto', blO: gt.bleedMode === 'open', blC: gt.bleedMode === 'closed', blOpen: gt.bleedOpen,
      cwOnl: gt.onlineWashTimer > 0,
      fghOn: gt.fghOn, fghOff: !gt.fghOn, fvO: !!st.fuelValveOpen, fvC: !st.fuelValveOpen,
      dlnA: gt.dlnAuto, dlnD: gt.dlnMode === 'diffusion', dlnP: gt.dlnMode === 'pilot_main', dlnM: gt.dlnMode === 'premix',
      mD: st.ignited && gt.dlnMode === 'diffusion', mP: st.ignited && gt.dlnMode === 'pilot_main', mM: st.ignited && gt.dlnMode === 'premix',
      tcaOn: gt.tcaOn, tcaOff: !gt.tcaOn,
      bfp1On: bs.bfp[0].run, bfp1Off: !bs.bfp[0].run, bfp2On: bs.bfp[1].run, bfp2Off: !bs.bfp[1].run,
      cbdO: hr.cbdOpen, cbdC: !hr.cbdOpen, scrA: hr.scr.nh3Auto, scrM: !hr.scr.nh3Auto, stkO: hr.stackDamperOpen, stkC: !hr.stackDamperOpen,
      lubeOn: tb.lube, lubeOff: !tb.lube, ehcOn: tb.ehc, ehcOff: !tb.ehc, drnO: tb.drainOpen, drnC: !tb.drainOpen,
      auxO: tb.auxSt, auxC: !tb.auxSt, glOn: tb.gland, glOff: !tb.gland, tgOn: tb.tgear, tgOff: !tb.tgear,
      sssA: sss.auto, sssE: !sss.auto && sss.engaged, sssD: !sss.auto && !sss.engaged, sssIn: sss.engaged, sssOut: !sss.engaged,
      h1000: tb.hold === 1000, h2100: tb.hold === 2100, h3000: tb.hold === 3000, r1: tb.rate === 1, r2: tb.rate === 2, r3: tb.rate === 3,
      stTrip: !!st.stTripped, avrOn: tb.avrOn, avrOff: !tb.avrOn, brkOn: tb.brk, brkOff: !tb.brk,
      cw1On: cd.cw[0].run, cw1Off: !cd.cw[0].run, cw2On: cd.cw[1].run, cw2Off: !cd.cw[1].run,
      vpOn: cd.vp, vpOff: !cd.vp, vbO: cd.vbOpen, vbC: !cd.vbOpen,
      cp1On: bs.cp[0].run, cp1Off: !bs.cp[0].run, cp2On: bs.cp[1].run, cp2Off: !bs.cp[1].run,
      ccw1On: aux.ccw[0].run, ccw1Off: !aux.ccw[0].run, ccw2On: aux.ccw[1].run, ccw2Off: !aux.ccw[1].run,
      dwOn: bs.dw.run, dwOff: !bs.dw.run, dwRg: bs.dw.regen > 0,
      sfcOn: aux.sfcOn, sfcOff: !aux.sfcOn, sfcRun: aux.sfcOn && st.speedRpm < 2900,
      edgOn: aux.edg.run, edgOff: !aux.edg.run, edgBrk: aux.edg.brk,
      loopOk: !aux.loopLost, loopLost: !!aux.loopLost, busOk: !aux.loopLost || aux.edg.brk, busLost: !!aux.loopLost,
      mu1On: bs.mu[0].run, mu1Off: !bs.mu[0].run, mu2On: bs.mu[1].run, mu2Off: !bs.mu[1].run,
      pol0u: bs.pol[0].use, pol0r: bs.pol[0].regen > 0, pol1u: bs.pol[1].use, pol1r: bs.pol[1].regen > 0,
      malOn: !!bs.malfunctions, malOff: !bs.malfunctions
    };
    Object.keys(bs.byp).forEach(function (k) { O['byp_' + k + '_on'] = !!bs.byp[k]; O['byp_' + k + '_off'] = !bs.byp[k]; });
    return O;
  }

  function pushHist(bs) {
    var st = bs.core;
    hist.push({ t: st.t, mw: st.grossMW, gt: st.gtPowerMW, stmw: st.stPowerMW, tit: st.titC, exh: st.exhaustTempC,
      hpP: st.hpSteamPressureMPa, hpL: st.hpLevelMm, nox: bs.hrsg.scr.noxOutPpm, vac: bs.cond.vac, rpm: st.speedRpm,
      dyn: bs.gt.combDynKPa, eta: st.ccEtaNet * 100, inDp: bs.gt.inletDpKPa, surge: bs.gt.surgeMarginPct, cP: st.compressorExitKPa,
      air: st.airFlowKgS, blade: bs.gt.bladeTempC, rhT: bs.hrsg.rhTempC, vib: bs.tb.vib });
    if (hist.length > 1200) hist.shift();
  }

  var NAMES = { air: ['吸気・燃焼', 'AIR INLET / COMPRESSOR / COMBUSTOR'], hrsg: ['HRSG・復水', 'HRSG / CONDENSATE'],
    turb: ['ST・電源', 'STEAM TURBINE / POWER SUPPLY'], aux: ['記録・保守', 'RECORDS / MAINTENANCE'] };

  function render(bs) {
    if (!built) { buildOnce(); if (global.PPBoard4 && PPBoard4.on()) PPBoard4.fit(); }   // 作った部品(インターロックなど)を、すぐ盤に並べる
    var st = bs.core;
    if (st.t - lastHistT >= 2) { lastHistT = st.t; pushHist(bs); }
    setTxt($('#hMW'), fmt(st.grossMW, 0)); setTxt($('#hCmd'), fmt(st.loadDemandMW, 0)); setTxt($('#hAmb'), fmt(st.ambTempC, 0));
    setTxt($('#hClock'), fmtClock(st.t));
    setTxt($('#tabStat'), 'TIT ' + fmt(st.titC, 0) + '℃  効率 ' + fmt(st.ccEtaNet * 100, 1) + '%');
    var viewEl = (activeView || (global.PPBoard4 && PPBoard4.seen('view-turb'))) && $('#extView');   // 1 つのタブに、いくつかの画面の欄が並ぶことがある(js/board4.js)
    if (!viewEl) return;
    var V = values(bs);
    $$('[data-bv]', viewEl).forEach(function (el) { var k = el.dataset.bv; if (k in V) setTxt(el, fmt(V[k][0], V[k][1])); });
    $$('[data-bm]', viewEl).forEach(function (el) {
      var k = el.dataset.bm, bar = el.parentNode, rg = (bar.dataset.range || '0,100').split(',').map(Number);
      if (k in V) PPPut.S(el, 'left', PPPut.P(clamp((V[k][0] - rg[0]) / (rg[1] - rg[0]), 0, 1) * 100));
    });
    var O = flags(bs);
    $$('[data-bo]', viewEl).forEach(function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); });
    var G = function (k) { return function (p) { return p[k]; }; };
    if (PPBoard4.seen('view-hrsg')) drawTrend($('#trendHrsgC'), [
      { get: G('hpL'), lo: -300, hi: 300, unit: 'mm', color: '#b8321f' }, { get: G('hpP'), lo: 0, hi: 20, unit: 'MPa', color: '#27407e' }]);
    if (PPBoard4.seen('view-turb')) {
      if (global.PPDial) { PPDial.set('dGenHz', bs.tb.genHz); PPDial.set('dGenKv', bs.tb.genKv); PPDial.set('dGenMW', st.grossMW); }
      PPDial.sync('syncNeedle', bs.tb.brk ? 0 : bs.tb.phase, bs.tb.slipHz || 0, (bs.core || {}).t);
      drawTrend($('#trendTurbC'), [
        { get: G('vac'), lo: 0, hi: 100, unit: 'kPa', color: '#27407e' },
        { get: G('vib'), lo: 0, hi: 10, dec: 1, unit: 'mm/s', color: '#2d7a36' }]);
    }
    if (PPBoard4.seen('view-aux')) {
      var on = AUX_TRENDS.filter(function (x) { return auxTrendOn[x.k]; });
      drawTrend($('#trendAuxC'), on.length ? on : [AUX_TRENDS[0]]);
      renderMaintenance(bs);
      var ab = $('#almHistBody');
      if (ab) {
        var ah = bs.alarmHist || [];
        PPPut.H(ab, ah.length ? ah.map(function (a) { return '<tr class="lv' + a.lv + '"><td class="num">' + fmtClock(a.t) + '</td><td>' + a.tag + '</td><td>' + a.msg + '</td></tr>'; }).join('')
          : '<tr><td colspan="3" style="text-align:center;color:#666">履歴なし</td></tr>');
      }
      var rws = $('#rewSel');
      if (rws && rws._cnt !== bs.snapshots.length) {
        rws._cnt = bs.snapshots.length;
        rws.innerHTML = bs.snapshots.length ? bs.snapshots.map(function (x) { return '<option value="' + x.idx + '">' + fmtClock(x.t) + ' 時点</option>'; }).join('')
          : '<option value="">5分経過後に自動記録</option>';
      }
    }
  }
  function renderNow() { render(bop.getState()); }

  function show(v) {
    if (!NAMES[v]) v = 'air';
    activeView = v;
    $$('.pwr-view').forEach(function (el) { el.classList.toggle('act', el.id === 'view-' + v); });
    var cur = $('#views');
    if (bop) renderNow();
    if (global.PPEdgeMeter) PPEdgeMeter.scan(cur);
    if (global.PPNeedle && PPNeedle.snap) PPNeedle.snap(cur);
    if (global.PPDial && PPDial.snap) PPDial.snap(cur);
    if (global.PPSMA && PPSMA.snap) PPSMA.snap(cur);
    if (global.PPBezel) PPBezel.run();
  }
  function hide() { activeView = null; $$('.pwr-view').forEach(function (el) { el.classList.remove('act'); }); }
  function attach(s, ic) {
    sim = s; bop = new B.GtccBOP(sim, ic || 'cold');
    global.__gtccBop = bop;
    hist = []; lastHistT = -99; selRep = null; selEq = null;
    pushHist(bop.getState());
    if (bop) renderNow();
  }
  function step(dt, scale) {
    if (!bop) return sim.step(dt, scale);
    var bs = bop.step(dt, scale);
    if (bs && bs.core && bs.core.t - lastHistT >= 2) { lastHistT = bs.core.t; pushHist(bs); }
    return sim.getState();
  }
  // ---- 保存・読込 (2・3・8号機・10号機と同形式: #simbar ボタン → 5 枠, 主操作盤と拡張6画面の状態をまとめて保存) ----
  var SAVE_KEY = 'pps_gtcc_slot_';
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
  (function setupSave() {
    var sm = $('#saveModal'), sb = $('#saveOpenBtn'), sc = $('#saveCloseBtn');
    if (!sm || !sb) return;
    sb.addEventListener('click', function () { refreshSaveSlots(); sm.classList.add('act'); });
    if (sc) sc.addEventListener('click', function () { sm.classList.remove('act'); });
    sm.addEventListener('click', function (e) {
      if (e.target === sm) { sm.classList.remove('act'); return; }
      if (!bop) return;
      var sv = e.target.closest && e.target.closest('[data-save]');
      if (sv) {
        var slot = +sv.dataset.save, st = bop.getState();
        var payload = { meta: fmtClock(st.t) + ' ' + Math.round(st.core.grossMW) + 'MW', data: bop.serialize() };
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
          hist = []; lastHistT = -99;
          pushHist(bop.getState());
          sm.classList.remove('act');
          showNotice('枠 ' + (lslot + 1) + ' を読込完了');
          if (bop) renderNow();
          if (typeof global.render === 'function') { try { global.render(); } catch (err) {} }
        }
      }
    });
  })();

  global.GtccExt = {
    NAMES: NAMES, attach: attach, step: step, show: show, hide: hide,
    act: function (a) { return bop ? bop.act(a) : false; },
    render: function () { if (bop) renderNow(); },
    bop: function () { return bop; }
  };
})(window);
