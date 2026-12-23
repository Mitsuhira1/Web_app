/*
 * power-sim / 8号機 石炭火力 N600-16.7/538/538 8タブ拡張 UI ドライバ (見本用)
 * 1〜3号機と完全同一の描画品質:
 *  - 多軸目盛付き記録紙 (drawTrend)
 *  - 微粉炭ミル A〜E 監視表 / バランスドラフト(-50Pa)・GAH / 過熱・再熱スプレイ / スートブロワ・缶水水質
 *  - 3000rpm 再熱タービン模式板 (SteamTurbMimic) / 発電機丸計器 (50Hz/20kV/700MW)・同期検定器
 *  - 排煙処理 AQCS (SCR 脱硝 / ESP 4区画 / 湿式石灰石 FGD / CEMS 適合監視 / 12連インターロック)
 *  - 全号機共通 現場報告 (61-01 固定12行 + 61-11 2段構造機器窓3×4)
 *  - PPCtl (20個超ロータリー切替・カバー付TG停止・ピストル遮断器) 自動構築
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
  var hist = [], lastHistT = -99;
  var selRep = null, selEq = null;
  var repRows = null, repWins = {};
  var noticeTimer = null, built = false, lastBs = null;

  var AUX_TRENDS = [
    { k: 'mw',    label: '電気出力',   color: '#b8321f', get: function (p) { return p.mw; },    lo: 0,    hi: 700,  dec: 0, unit: 'MW' },
    { k: 'dp',    label: 'ドラム圧力', color: '#27407e', get: function (p) { return p.dp; },    lo: 0,    hi: 22,   dec: 1, unit: 'MPa' },
    { k: 'dl',    label: 'ドラム水位', color: '#2d7a36', get: function (p) { return p.dl; },    lo: -300, hi: 300,  dec: 0, unit: 'mm' },
    { k: 'mst',   label: '主蒸気温度', color: '#8a5a14', get: function (p) { return p.mst; },   lo: 0,    hi: 600,  dec: 0, unit: '℃' },
    { k: 'rht',   label: '再熱温度',   color: '#6a3d9a', get: function (p) { return p.rht; },   lo: 0,    hi: 600,  dec: 0, unit: '℃' },
    { k: 'draft', label: '炉内圧',     color: '#1b7a7a', get: function (p) { return p.draft; }, lo: -400, hi: 300,  dec: 0, unit: 'Pa' },
    { k: 'o2',    label: '排ガスO2',   color: '#c46a10', get: function (p) { return p.o2; },    lo: 0,    hi: 10,   dec: 1, unit: '%' },
    { k: 'nox',   label: '出口NOx',    color: '#b8255f', get: function (p) { return p.nox; },   lo: 0,    hi: 150,  dec: 0, unit: 'ppm' },
    { k: 'sox',   label: '出口SOx',    color: '#4a5568', get: function (p) { return p.sox; },   lo: 0,    hi: 100,  dec: 0, unit: 'ppm' },
    { k: 'dust',  label: 'ばいじん',   color: '#7a4b1e', get: function (p) { return p.dust; },  lo: 0,    hi: 30,   dec: 1, unit: 'mg' },
    { k: 'vac',   label: '復水器真空', color: '#1b6d85', get: function (p) { return p.vac; },   lo: 0,    hi: 100,  dec: 0, unit: 'kPa' },
    { k: 'ph',    label: '缶水pH',     color: '#1e6b52', get: function (p) { return p.ph; },    lo: 7.5,  hi: 10.8, dec: 1, unit: 'pH' }
  ];
  var auxTrendOn = { mw: true, dp: true, mst: true, nox: true };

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

  var SAVE_KEY = 'pps_steam_slot_';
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
    var B = global.SteamBOP;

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

    // 3. 12ch 自由選択記録計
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

    // 4. 発電機丸計器 & 同期検定器 (54-01: 50Hz / 20kV / 700MW)
    if (global.PPDial) {
      if ($('#dGenHz')) PPDial.fill('dGenHz', { min: 46, max: 54, major: 2, minor: 4, unit: 'Hz', digits: 0 });
      if ($('#dGenKv')) PPDial.fill('dGenKv', { min: 0, max: 25, major: 5, minor: 5, unit: 'kV', digits: 0 });
      if ($('#dGenMW')) PPDial.fill('dGenMW', { min: 0, max: 700, major: 100, minor: 5, unit: 'MW', digits: 0 });
      if ($('#syncSvg')) PPDial.syncFill('syncSvg', 'syncNeedle');
    }

    // 5. PPCtl 自動部品化 (ロータリー切替・カバー付TG停止・ピストル遮断器)
    if (global.PPCtl) {
      var A = function (a) { return '[data-bact="' + a + '"]'; };
      var sels = [
        [A('o2-auto'), A('o2-man')],
        [A('spray-auto'), A('spray-man')],
        [A('hw-auto'), A('hw-man')],
        [A('lvl-1e'), A('lvl-3e')],
        { b: [A('hold-600'), A('hold-1500'), A('hold-2400'), A('hold-3000')], span: 150 },
        [A('rate-1'), A('rate-2'), A('rate-3')],
        [A('byp-auto'), A('byp-man')],
        [A('scr-auto'), A('scr-man')],
        [A('fgd-lime-auto'), A('fgd-lime-man')]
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
      if (bOff && bOn) PPCtl.pistol(bOff, bOn, { offLabel: '開放', onLabel: '投入', poll: true, isOn: function () { return !!(global.__steamBop && global.__steamBop._tb.state.brk); } });
    }

    // 6. 保存・読込モーダル & 巻き戻し
    refreshSaveSlots();
    var sm = $('#saveModal'), sb = $('#saveOpenBtn'), sc = $('#saveCloseBtn');
    if (sb && sm) sb.addEventListener('click', function () { refreshSaveSlots(); sm.classList.add('act'); });
    if (sc && sm) sc.addEventListener('click', function () { sm.classList.remove('act'); });
    if (sm) sm.addEventListener('click', function (e) { if (e.target === sm) sm.classList.remove('act'); });

    document.addEventListener('click', function (e) {
      var bop = global.__steamBop; if (!bop) return;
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
        var obj = JSON.parse(raw);
        if (bop.restore(obj.data)) {
          hist = []; lastHistT = -99;
          if (sm) sm.classList.remove('act');
          showNotice('枠 ' + (lslot + 1) + ' を読込完了');
          if (global.__steamRenderNow) global.__steamRenderNow();
        }
        return;
      }
      var ru = e.target.closest && e.target.closest('[data-repeq]');
      if (ru) {
        selEq = ru.dataset.repeq; selRep = -1;
        bop.act('rep-open-' + selEq);
        if (global.__steamRenderNow) global.__steamRenderNow();
        return;
      }
      var el = e.target.closest && e.target.closest('[data-bact]');
      if (!el || el.classList.contains('nogo')) return;
      var act = el.dataset.bact;
      if (act === 'ack-hist') { var ab = $('#bAck'); if (ab) ab.click(); return; }
      if (act === 'o2-auto') { bop.sim.setO2Auto(true); if (global.__steamRenderNow) global.__steamRenderNow(); return; }
      if (act === 'o2-man')  { bop.sim.setO2Auto(false); if (global.__steamRenderNow) global.__steamRenderNow(); return; }
      if (act === 'lvl-1e')  { bop.sim.setFeedMode('1element'); bop.sim.setFeedAuto(true); if (global.__steamRenderNow) global.__steamRenderNow(); return; }
      if (act === 'lvl-3e')  { bop.sim.setFeedMode('3element'); bop.sim.setFeedAuto(true); if (global.__steamRenderNow) global.__steamRenderNow(); return; }
      var res = bop.act(act);
      if (typeof res === 'string') showNotice(res);
      if (global.__steamRenderNow) global.__steamRenderNow();
    });

    var rw = $('#btnRewind');
    if (rw) rw.addEventListener('click', function () {
      var bop = global.__steamBop, sel = $('#rewSel');
      if (!bop || !sel || sel.value === '') return;
      var d = bop._hist.getSnapData(+sel.value);
      if (!d) return;
      if (bop.restore(d)) {
        hist = []; lastHistT = -99;
        showNotice('自動記録時点へ巻き戻しました');
        if (global.__steamRenderNow) global.__steamRenderNow();
      }
    });
  }

  function renderMaintenance(bs) {
    var B = global.SteamBOP;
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
    var st = bs.core, coal = bs.coal, blr = bs.boiler, da = bs.da, tb = bs.tb, cd = bs.cond, bp = bs.bypass, aq = bs.aqcs;
    var mills = coal.mills;
    var avgBunk = mills.reduce(function (a, m) { return a + m.bunkerPct; }, 0) / 5;
    var maxMillT = Math.max.apply(null, mills.map(function (m) { return m.outTempC; }));
    var fuelTph = st.fuelFlowKgS * 3.6;
    var feedTph = st.feedFlowKgS * 3.6;
    var stmTph = st.steamFlowKgS * 3.6;

    if (hist.length === 0 || st.t - lastHistT >= 2) {
      lastHistT = st.t;
      hist.push({
        t: st.t,
        mw: st.grossMW,
        dp: st.drumPressureMPa,
        dl: st.drumLevelIndicatedMm,
        mst: st.mainSteamTempC,
        rht: st.reheatSteamTempC,
        shm: st.shMetalTempC,
        shsp: blr.shSprayTph,
        draft: coal.furnaceDraftPa,
        o2: st.excessO2Pct,
        co: coal.coPpm,
        fuelTph: fuelTph,
        avgBunk: avgBunk,
        maxMillT: maxMillT,
        beff: st.boilerEff * 100,
        gahDp: coal.gah.dpKPa,
        gahAirT: coal.gah.airOutTempC,
        gahFoul: coal.gah.foulingPct,
        foulPct: (st.fouling || 0) * 100,
        flueT: st.flueTempC,
        ph: blr.ph,
        po4: blr.po4MgL,
        daL: da ? da.level : 2.1,
        hw: bs.hw.level,
        feedTph: feedTph,
        rpm: tb.rpm,
        vac: cd.vac,
        metT: tb.metalT,
        nox: aq.scr.noxOutPpm,
        sox: aq.fgd.soxOutPpm,
        dust: aq.esp.dustOutMgM3,
        slip: aq.scr.nh3SlipPpm
      });
      if (hist.length > 620) hist.shift();
    }
    if (activeView === 'main' || activeView === 'dia') return;

    var viewEl = $('#view-' + activeView);
    if (!viewEl) return;

    var bfpOn = st.bfpRun || [true, true];
    var bfpN = (bfpOn[0] ? 1 : 0) + (bfpOn[1] ? 1 : 0) + (bs.mbfpRun ? 1 : 0);
    var perBfp = bfpN > 0 ? feedTph / bfpN : 0;
    var espOnN = aq.esp.fields.filter(Boolean).length;
    var noxEff = aq.scr.noxInPpm > 1 ? clamp((1 - aq.scr.noxOutPpm / aq.scr.noxInPpm) * 100, 0, 100) : 0;
    var soxEff = aq.fgd.soxInPpm > 1 ? clamp((1 - aq.fgd.soxOutPpm / aq.fgd.soxInPpm) * 100, 0, 100) : 0;
    var millsOnN = mills.filter(function (m) { return m.run; }).length;

    var V = {
      // Coal / Combustion
      bnk0: fmt(mills[0].bunkerPct, 0), bnk1: fmt(mills[1].bunkerPct, 0), bnk2: fmt(mills[2].bunkerPct, 0),
      bnk3: fmt(mills[3].bunkerPct, 0), bnk4: fmt(mills[4].bunkerPct, 0),
      mt0: fmt(mills[0].outTempC, 0), mt1: fmt(mills[1].outTempC, 0), mt2: fmt(mills[2].outTempC, 0),
      mt3: fmt(mills[3].outTempC, 0), mt4: fmt(mills[4].outTempC, 0),
      millN: String(millsOnN), fuelTph: fmt(fuelTph, 0), avgBnk: fmt(avgBunk, 0),
      draftPa: sgn(coal.furnaceDraftPa, 0), exO2: fmt(st.excessO2Pct, 1), coPpm: fmt(coal.coPpm, 0),
      airTph: fmt(st.airFlowKgS * 3.6, 0), bEff: fmt(st.boilerEff * 100, 1),
      flueT: fmt(st.flueTempC, 0), heatMW: fmt(st.heatInputMW, 0),
      gahDp: fmt(coal.gah.dpKPa, 2), gahFoul: fmt(coal.gah.foulingPct, 1), gahAirT: fmt(coal.gah.airOutTempC, 0),
      // Boiler / Chem
      msT: fmt(st.mainSteamTempC, 1), rhT: fmt(st.reheatSteamTempC, 1),
      shMet: fmt(st.shMetalTempC, 0), rhMet: fmt(st.reheatMetalTempC, 0),
      shSp: fmt(blr.shSprayTph, 0), rhSp: fmt(blr.rhSprayTph, 0),
      drumP: fmt(st.drumPressureMPa, 2), msP: fmt(st.mainSteamPressureMPa, 2),
      drTop: fmt(st.drumTopC, 0), drBot: fmt(st.drumBotC, 0), drDt: fmt(Math.round(st.drumTopC) - Math.round(st.drumBotC), 0),
      tsatC: fmt(st.drumTsatC, 1), shDeg: fmt(Math.max(0, st.mainSteamTempC - st.drumTsatC), 0),
      foulPct: fmt((st.fouling || 0) * 100, 1),
      sootW: blr.sootWallTimer > 0 ? fmt(blr.sootWallTimer, 0) : '0',
      sootC: blr.sootConvTimer > 0 ? fmt(blr.sootConvTimer, 0) : '0',
      blrPh: fmt(blr.ph, 2), blrPo4: fmt(blr.po4MgL, 1), cbdPct: fmt(blr.cbdOpen ? blr.cbdPct : 0, 0),
      dlInd: sgn(st.drumLevelIndicatedMm, 0), dlTrue: sgn(st.drumLevelTrueMm, 0),
      bubVol: fmt(st.bubbleVolumeM3, 1), circTph: fmt(st.circulationKgS * 3.6, 0),
      ervTph: fmt((st.ervKgS || 0) * 3.6, 0),
      stmTph: fmt(stmTph, 0), netEff: fmt(st.netEfficiency * 100, 1),
      grossMW: fmt(st.grossMW, 0), auxMW: fmt(st.auxMW, 1), netMW: fmt(st.netMW, 0),
      // Feed / Cond / DA
      cstA: fmt(bs.cst[0] * 100, 0), cstB: fmt(bs.cst[1] * 100, 0),
      hwL: fmt(bs.hw.level, 0), hwV: fmt(bs.hw.valve * 100, 0),
      cpF: fmt(bs.cpFlowTph, 0), cpN: String(bs.cp.filter(function (c) { return c.run; }).length),
      dwFlow: fmt(bs.dw.flow, 0), dwTank: fmt(bs.dw.tank * 100, 0), dwCap: fmt(bs.dw.cap * 100, 0), dwCond: fmt(bs.dw.cond, 2),
      pol0: fmt(bs.pol[0].cap * 100, 0), pol1: fmt(bs.pol[1].cap * 100, 0), secCond: fmt(bs.secCond, 2),
      daL: fmt(da ? da.level : 2.1, 2), daP: fmt(da ? da.press : 0.78, 2),
      daLv: fmt(da ? da.lvValve * 100 : 48, 0), daSt: fmt(da ? da.stValve * 100 : 50, 0),
      bfpN: String(bfpN), bfpAf: fmt(bfpOn[0] ? perBfp : 0, 0), bfpBf: fmt(bfpOn[1] ? perBfp : 0, 0), mbfpF: fmt(bs.mbfpRun ? perBfp : 0, 0),
      feedT: fmt(st.feedTempC, 1), feedTph: fmt(feedTph, 0), fcvPos: fmt((st.feedValve || 0) * 100, 0),
      // Turbine / Cond
      lubeP: fmt(tb.lube ? 0.15 : 0, 2), ehcP: fmt(tb.ehc ? 11.0 : 0, 1),
      auxP: fmt(tb.auxSt ? 1.20 : 0, 2), glP: fmt(tb.gland ? 0.03 : 0, 2),
      tgRpm: fmt(tb.rpm, 0), statorT: fmt(bs.statorT, 0),
      vib: fmt(tb.vib, 1), dexp: sgn(tb.dexp, 1), brgT: fmt(tb.bearingT, 0), metT: fmt(tb.metalT, 0),
      tbRpm: fmt(tb.rpm, 0), tbRef: fmt(tb.rpmRef, 0), gridHz: fmt(bs.gridHz || 50, 2), h2P: fmt(tb.h2PressMPa, 2),
      vac: fmt(cd.vac, 1),
      cw1f: fmt(cd.cw[0].run ? 34 : 0, 0), cw2f: fmt(cd.cw[1].run ? 34 : 0, 0), cw3f: fmt(cd.cw[2].run ? 34 : 0, 0),
      hpMet: fmt(st.hpMetalTempC, 0), ipMet: fmt(st.ipMetalTempC, 0),
      allowR: fmt(st.allowableLoadRateMWmin, 1), lifePct: fmt((st.lifeConsumption || 0) * 100, 3),
      hpbPct: fmt(bp.hpbPct, 0), lpbPct: fmt(bp.lpbPct, 0),
      // AQCS (SCR / ESP / FGD / CEMS)
      noxOut: fmt(aq.scr.noxOutPpm, 1), noxIn: fmt(aq.scr.noxInPpm, 0),
      nh3Slip: fmt(aq.scr.nh3SlipPpm, 1), scrCatT: fmt(aq.scr.catTempC, 0), nh3V: fmt(aq.scr.nh3ValvePct, 0),
      dustOut: fmt(aq.esp.dustOutMgM3, 1), ashHop: fmt(aq.esp.hopperPct, 0),
      espKv1: fmt((aq.esp.kv[0] + aq.esp.kv[1]) / 2, 0), espKv3: fmt((aq.esp.kv[2] + aq.esp.kv[3]) / 2, 0),
      soxOut: fmt(aq.fgd.soxOutPpm, 1), soxIn: fmt(aq.fgd.soxInPpm, 0),
      fgdPh: fmt(aq.fgd.slurryPh, 2), gypTph: fmt(aq.fgd.gypsumTph, 1), limePct: fmt(aq.fgd.limeFeedPct, 0),
      noxEff: fmt(noxEff, 1), soxEff: fmt(soxEff, 1), espCnt: String(espOnN),
      // Money
      mSales: fmt(bs.money.sales * 1000, 0), mFuel: fmt(bs.money.fuel * 1000, 0),
      mChem: fmt(bs.money.chem * 1000, 0), mRep: fmt(bs.money.repair * 1000, 0), mBal: fmt(bs.money.bal * 1000, 0)
    };
    $$('[data-bv]', viewEl).forEach(function (el) { var k = el.dataset.bv; if (k in V) setTxt(el, V[k]); });

    var M = {
      bnk0: mills[0].bunkerPct, bnk1: mills[1].bunkerPct, bnk2: mills[2].bunkerPct, bnk3: mills[3].bunkerPct, bnk4: mills[4].bunkerPct,
      mt0: clamp(mills[0].outTempC / 110 * 100, 0, 100), mt1: clamp(mills[1].outTempC / 110 * 100, 0, 100),
      mt2: clamp(mills[2].outTempC / 110 * 100, 0, 100), mt3: clamp(mills[3].outTempC / 110 * 100, 0, 100), mt4: clamp(mills[4].outTempC / 110 * 100, 0, 100),
      draftPa: clamp((coal.furnaceDraftPa + 400) / 700 * 100, 0, 100),
      exO2: clamp(st.excessO2Pct / 10 * 100, 0, 100),
      coPpm: clamp(coal.coPpm / 500 * 100, 0, 100),
      gahDp: clamp(coal.gah.dpKPa / 5 * 100, 0, 100), gahFoul: clamp(coal.gah.foulingPct / 80 * 100, 0, 100), gahAirT: clamp(coal.gah.airOutTempC / 360 * 100, 0, 100),
      msT: clamp(st.mainSteamTempC / 600 * 100, 0, 100), rhT: clamp(st.reheatSteamTempC / 600 * 100, 0, 100),
      shMet: clamp(st.shMetalTempC / 650 * 100, 0, 100), rhMet: clamp(st.reheatMetalTempC / 650 * 100, 0, 100),
      shSp: clamp(blr.shSprayTph / 140 * 100, 0, 100), rhSp: clamp(blr.rhSprayTph / 60 * 100, 0, 100),
      foulPct: clamp((st.fouling || 0) * 100 / 25 * 100, 0, 100),
      flueT: clamp((st.flueTempC - 80) / 140 * 100, 0, 100),
      bEff: clamp((st.boilerEff * 100 - 80) / 15 * 100, 0, 100),
      blrPh: clamp((blr.ph - 7.5) / 3.3 * 100, 0, 100), blrPo4: clamp(blr.po4MgL / 15 * 100, 0, 100),
      cbdPct: clamp(blr.cbdOpen ? blr.cbdPct : 0, 0, 100),
      heatMW: clamp(st.heatInputMW / 1800 * 100, 0, 100), stmTph: clamp(stmTph / 2400 * 100, 0, 100), netEff: clamp(st.netEfficiency * 100 / 45 * 100, 0, 100),
      cstA: bs.cst[0] * 100, cstB: bs.cst[1] * 100, hwL: clamp((bs.hw.level + 400) / 800 * 100, 0, 100), hwV: bs.hw.valve * 100,
      dwTank: bs.dw.tank * 100, dwCap: bs.dw.cap * 100, dwCond: clamp(bs.dw.cond / 2 * 100, 0, 100),
      daL: clamp((da ? da.level : 2.1) / 3.2 * 100, 0, 100), daP: clamp((da ? da.press : 0.78) / 1.0 * 100, 0, 100),
      daLv: clamp((da ? da.lvValve : 0.48) * 100, 0, 100), daSt: clamp((da ? da.stValve : 0.5) * 100, 0, 100),
      feedTph: clamp(feedTph / 2400 * 100, 0, 100), feedT: clamp(st.feedTempC / 280 * 100, 0, 100), fcvPos: clamp((st.feedValve || 0) * 100, 0, 100),
      vib: clamp(tb.vib / 10 * 100, 0, 100), dexp: clamp((tb.dexp + 4) / 8 * 100, 0, 100),
      brgT: clamp(tb.bearingT / 120 * 100, 0, 100), metT: clamp(tb.metalT / 600 * 100, 0, 100),
      vac: clamp(cd.vac, 0, 100),
      hpMet: clamp(st.hpMetalTempC / 600 * 100, 0, 100), ipMet: clamp(st.ipMetalTempC / 600 * 100, 0, 100),
      allowR: clamp(st.allowableLoadRateMWmin / 12 * 100, 0, 100),
      noxOut: clamp(aq.scr.noxOutPpm / 150 * 100, 0, 100), noxIn: clamp(aq.scr.noxInPpm / 400 * 100, 0, 100),
      nh3Slip: clamp(aq.scr.nh3SlipPpm / 15 * 100, 0, 100), scrCatT: clamp(aq.scr.catTempC / 450 * 100, 0, 100),
      dustOut: clamp(aq.esp.dustOutMgM3 / 30 * 100, 0, 100), ashHop: clamp(aq.esp.hopperPct, 0, 100),
      soxOut: clamp(aq.fgd.soxOutPpm / 100 * 100, 0, 100), soxIn: clamp(aq.fgd.soxInPpm / 900 * 100, 0, 100),
      fgdPh: clamp((aq.fgd.slurryPh - 3.5) / 3.7 * 100, 0, 100), gypTph: clamp(aq.fgd.gypsumTph / 20 * 100, 0, 100),
      noxAux: clamp(aq.scr.noxOutPpm / 100 * 100, 0, 100), soxAux: clamp(aq.fgd.soxOutPpm / 60 * 100, 0, 100), dustAux: clamp(aq.esp.dustOutMgM3 / 25 * 100, 0, 100)
    };
    $$('[data-bm]', viewEl).forEach(function (el) { var k = el.dataset.bm; if (k in M) el.style.left = clamp(M[k], 0, 100).toFixed(1) + '%'; });

    var ff = st.fans || { fdfA: false, fdfB: false, idfA: false, idfB: false };
    var is1e = st.feedMode === '1element' || st.feedMode === '1e';
    var O = {
      convOn: coal.conveyorOn, convOff: !coal.conveyorOn,
      paf1On: coal.paf[0].run, paf1Off: !coal.paf[0].run, paf2On: coal.paf[1].run, paf2Off: !coal.paf[1].run,
      fdfAOn: !!ff.fdfA, fdfAOff: !ff.fdfA, fdfBOn: !!ff.fdfB, fdfBOff: !ff.fdfB,
      idfAOn: !!ff.idfA, idfAOff: !ff.idfA, idfBOn: !!ff.idfB, idfBOff: !ff.idfB,
      oilOn: coal.oilGunOn, oilOff: !coal.oilGunOn,
      o2A: !!st.o2Auto, o2M: !st.o2Auto,
      prgOn: !!st.purging || !!st.purgeDone, ignOn: !!st.burning,
      gah1On: !!coal.gah.run[0], gah1Off: !coal.gah.run[0], gah2On: !!coal.gah.run[1], gah2Off: !coal.gah.run[1],
      spAuto: blr.sprayAuto, spMan: !blr.sprayAuto,
      sootWOn: blr.sootWallTimer > 0, sootCOn: blr.sootConvTimer > 0,
      po4On: blr.po4PumpOn, po4Off: !blr.po4PumpOn, avtOn: blr.avtPumpOn, avtOff: !blr.avtPumpOn,
      cbdO: blr.cbdOpen, cbdC: !blr.cbdOpen,
      mu1On: bs.mu[0].run, mu1Off: !bs.mu[0].run, mu2On: bs.mu[1].run, mu2Off: !bs.mu[1].run,
      hwA: bs.hw.auto, hwM: !bs.hw.auto,
      cp1On: bs.cp[0].run, cp1Off: !bs.cp[0].run, cp2On: bs.cp[1].run, cp2Off: !bs.cp[1].run, cp3On: bs.cp[2].run, cp3Off: !bs.cp[2].run,
      dwOn: bs.dw.run, dwOff: !bs.dw.run, dwRg: bs.dw.regen > 0,
      pol0u: bs.pol[0].use, pol0r: bs.pol[0].regen > 0, pol1u: bs.pol[1].use, pol1r: bs.pol[1].regen > 0,
      lphOn: !!st.lpHeaterOn, lphOff: !st.lpHeaterOn, hphOn: !!st.hpHeaterOn, hphOff: !st.hpHeaterOn,
      bfp1On: !!bfpOn[0], bfp1Off: !bfpOn[0], bfp2On: !!bfpOn[1], bfp2Off: !bfpOn[1],
      mbfpOn: !!bs.mbfpRun, mbfpOff: !bs.mbfpRun,
      lvl1: is1e, lvl3: !is1e,
      dlHH: st.drumLevelIndicatedMm > 200, dlLL: st.drumLevelIndicatedMm < -200,
      dpHi: st.drumPressureMPa > 19.6, daLo: !!(da && (da.level < 0.7 || da.press < 0.2)),
      lubeOn: tb.lube, lubeOff: !tb.lube, ehcOn: tb.ehc, ehcOff: !tb.ehc,
      drnO: tb.drainOpen, drnC: !tb.drainOpen, auxO: tb.auxSt, auxC: !tb.auxSt,
      glOn: tb.gland, glOff: !tb.gland, tgOn: tb.tgear, tgOff: !tb.tgear,
      stOn: bs.statorCoolOn, stOff: !bs.statorCoolOn, soakAct: !!st.soakActive,
      h600: tb.hold === 600, h1500: tb.hold === 1500, h2400: tb.hold === 2400, h3000: tb.hold === 3000,
      r1: tb.rate === 1, r2: tb.rate === 2, r3: tb.rate === 3,
      bpA: bp.auto, bpM: !bp.auto,
      tgTrip: !!st.turbineTripped, avrOn: tb.avrOn, avrOff: !tb.avrOn, brkOn: tb.brk, brkOff: !tb.brk,
      cw1On: cd.cw[0].run, cw1Off: !cd.cw[0].run, cw2On: cd.cw[1].run, cw2Off: !cd.cw[1].run, cw3On: cd.cw[2].run, cw3Off: !cd.cw[2].run,
      vpOn: !!cd.vp, vpOff: !cd.vp, vbO: cd.vbOpen, vbC: !cd.vbOpen,
      scrA: aq.scr.nh3Auto, scrM: !aq.scr.nh3Auto,
      esp1On: !!aq.esp.fields[0], esp1Off: !aq.esp.fields[0], esp2On: !!aq.esp.fields[1], esp2Off: !aq.esp.fields[1],
      esp3On: !!aq.esp.fields[2], esp3Off: !aq.esp.fields[2], esp4On: !!aq.esp.fields[3], esp4Off: !aq.esp.fields[3],
      ashOn: aq.esp.ashEvacOn, ashOff: !aq.esp.ashEvacOn,
      fgd1On: aq.fgd.circPumps[0].run, fgd1Off: !aq.fgd.circPumps[0].run,
      fgd2On: aq.fgd.circPumps[1].run, fgd2Off: !aq.fgd.circPumps[1].run,
      fgd3On: aq.fgd.circPumps[2].run, fgd3Off: !aq.fgd.circPumps[2].run,
      oxOn: aq.fgd.oxBlowerOn, oxOff: !aq.fgd.oxBlowerOn,
      limeA: aq.fgd.limeAuto, limeM: !aq.fgd.limeAuto,
      noxHi: aq.scr.noxOutPpm > 45, soxHi: aq.fgd.soxOutPpm > 25,
      dustHi: aq.esp.dustOutMgM3 > 10, envPen: !!aq.envPenaltyActive,
      malOn: bs.malfunctions, malOff: !bs.malfunctions
    };
    Object.keys(bs.byp).forEach(function (k) { O['byp_' + k + '_on'] = !!bs.byp[k]; O['byp_' + k + '_off'] = !bs.byp[k]; });
    // ミル: 暖機中は「起動」、払い出し中は「停止」が点滅
    var BL = {}; mills.forEach(function (m, i) { O['m' + i + 'On'] = m.run || m.warm; O['m' + i + 'Off'] = !m.run && !m.warm; BL['m' + i + 'On'] = !!m.warm; BL['m' + i + 'Off'] = !m.warm && m.sweepT > 0; });
    $$('[data-bo]', viewEl).forEach(function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); if (k in BL) el.classList.toggle('blink', BL[k]); });

    if (activeView === 'coal') {
      var mtb = $('#millTblBody');
      if (mtb) {
        PPPut.H(mtb, mills.map(function (m) {
          return '<tr><td>' + m.id + '</td><td class="numv">' + (m.run ? '運転' : '停止') + '</td>'
            + '<td class="numv">' + fmt(m.feederPct, 0) + '</td>'
            + '<td class="numv">' + fmt(m.outTempC, 0) + '</td>'
            + '<td class="numv">' + fmt(m.flamePct, 0) + '</td></tr>';
        }).join(''));
      }
      drawTrend($('#trendMillC'), [
        { get: function (p) { return p.fuelTph; },  lo: 0, hi: 280, dec: 0, unit: 't/h', color: '#b8321f' },
        { get: function (p) { return p.avgBunk; },  lo: 0, hi: 100, dec: 0, unit: '炭%', color: '#27407e' },
        { get: function (p) { return p.maxMillT; }, lo: 0, hi: 110, dec: 0, unit: '℃',   color: '#2d7a36' },
        { get: function (p) { return p.beff; },     lo: 80, hi: 95, dec: 0, unit: '効%', color: '#8a5a14' }
      ]);
      drawTrend($('#trendDraftC'), [
        { get: function (p) { return p.draft; },   lo: -400, hi: 300, dec: 0, unit: 'Pa',  color: '#b8321f' },
        { get: function (p) { return p.o2; },      lo: 0,    hi: 10,  dec: 1, unit: 'O2%', color: '#27407e' },
        { get: function (p) { return p.fuelTph; }, lo: 0,    hi: 280, dec: 0, unit: 't/h', color: '#2d7a36' },
        { get: function (p) { return p.co; },      lo: 0,    hi: 500, dec: 0, unit: 'CO',  color: '#8a5a14' }
      ]);
      drawTrend($('#trendGahC'), [
        { get: function (p) { return p.gahDp; },   lo: 0, hi: 5,   dec: 1, unit: 'kPa', color: '#b8321f' },
        { get: function (p) { return p.gahAirT; }, lo: 0, hi: 360, dec: 0, unit: '℃',   color: '#27407e' },
        { get: function (p) { return p.gahFoul; }, lo: 0, hi: 80,  dec: 0, unit: '汚%', color: '#2d7a36' },
        { get: function (p) { return p.flueT; },   lo: 80, hi: 220, dec: 0, unit: '排℃', color: '#8a5a14' }
      ]);
    }
    if (activeView === 'boil') {
      drawTrend($('#trendSprC'), [
        { get: function (p) { return p.mst; },  lo: 0, hi: 600, dec: 0, unit: 'SH℃', color: '#b8321f' },
        { get: function (p) { return p.rht; },  lo: 0, hi: 600, dec: 0, unit: 'RH℃', color: '#27407e' },
        { get: function (p) { return p.shm; },  lo: 0, hi: 650, dec: 0, unit: '管℃', color: '#2d7a36' },
        { get: function (p) { return p.shsp; }, lo: 0, hi: 140, dec: 0, unit: 't/h', color: '#8a5a14' }
      ]);
      drawTrend($('#trendChemC'), [
        { get: function (p) { return p.ph; },      lo: 7.5, hi: 10.8, dec: 1, unit: 'pH',  color: '#b8321f' },
        { get: function (p) { return p.po4; },     lo: 0,   hi: 15,   dec: 0, unit: 'PO4', color: '#27407e' },
        { get: function (p) { return p.foulPct; }, lo: 0,   hi: 25,   dec: 0, unit: '汚%', color: '#2d7a36' },
        { get: function (p) { return p.flueT; },   lo: 80,  hi: 220,  dec: 0, unit: '排℃', color: '#8a5a14' }
      ]);
      drawTrend($('#trendBoilC'), [
        { get: function (p) { return p.dp; },  lo: 0,    hi: 22,  dec: 1, unit: 'MPa', color: '#b8321f' },
        { get: function (p) { return p.dl; },  lo: -300, hi: 300, dec: 0, unit: 'mm',  color: '#27407e' },
        { get: function (p) { return p.mst; }, lo: 0,    hi: 600, dec: 0, unit: 'SH℃', color: '#2d7a36' },
        { get: function (p) { return p.rht; }, lo: 0,    hi: 600, dec: 0, unit: 'RH℃', color: '#8a5a14' }
      ]);
    }
    if (activeView === 'feed') {
      drawTrend($('#trendFeedC'), [
        { get: function (p) { return p.dl; },      lo: -300, hi: 300,  dec: 0, unit: 'mm',  color: '#b8321f' },
        { get: function (p) { return p.daL; },     lo: 0,    hi: 3.2,  dec: 1, unit: 'DA',  color: '#27407e' },
        { get: function (p) { return p.hw; },      lo: -400, hi: 400,  dec: 0, unit: 'HW',  color: '#2d7a36' },
        { get: function (p) { return p.feedTph; }, lo: 0,    hi: 2400, dec: 0, unit: 't/h', color: '#8a5a14' }
      ]);
    }
    if (activeView === 'turb') {
      if (global.SteamTurbMimic) SteamTurbMimic.update(bs);
      if (global.PPDial) { PPDial.set('dGenHz', tb.genHz); PPDial.set('dGenKv', tb.genKv); PPDial.set('dGenMW', st.grossMW); }
      var nd = $('#syncNeedle');
      if (nd) nd.setAttribute('transform', 'rotate(' + (tb.brk ? 0 : tb.phase).toFixed(1) + ' 50 50)');
      drawTrend($('#trendTurbC'), [
        { get: function (p) { return p.rpm; },  lo: 0, hi: 3600, dec: 0, unit: 'rpm', color: '#b8321f' },
        { get: function (p) { return p.vac; },  lo: 0, hi: 100,  dec: 0, unit: 'kPa', color: '#27407e' },
        { get: function (p) { return p.metT; }, lo: 0, hi: 600,  dec: 0, unit: '℃',   color: '#2d7a36' },
        { get: function (p) { return p.mw; },   lo: 0, hi: 700,  dec: 0, unit: 'MW',  color: '#8a5a14' }
      ]);
    }
    if (activeView === 'aqcs') {
      drawTrend($('#trendAqcsC'), [
        { get: function (p) { return p.nox; },  lo: 0, hi: 150, dec: 0, unit: 'NOx', color: '#b8321f' },
        { get: function (p) { return p.sox; },  lo: 0, hi: 100, dec: 0, unit: 'SOx', color: '#27407e' },
        { get: function (p) { return p.dust; }, lo: 0, hi: 30,  dec: 1, unit: 'mg',  color: '#2d7a36' },
        { get: function (p) { return p.slip; }, lo: 0, hi: 15,  dec: 1, unit: 'NH3', color: '#8a5a14' }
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
    hist = []; lastHistT = -99;
    selRep = null; selEq = null;
    var rws = $('#rewSel'); if (rws) rws._cnt = -1;
  }

  global.SteamPreviewUI = { render: render, reset: reset, showNotice: showNotice, buildOnce: buildOnce };
})(window);
