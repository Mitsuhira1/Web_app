/* =====================================================================
 * power-sim 号機別 運転マニュアル (manuals.js)
 * - メニューの「運転マニュアル」タブの右側(見出し・文書のボタン・概要・手順書)を作る。
 * - 概要の中身は js/overview-data.js(メニューだけが読む)。見た目は css/manual.css。
 * - 日本語と英語の字を同じマスに重ねて両方置き、使わない方を隠す。マスの大きさは長い方で決まるので、
 *   言語を替えても何も動かない(2026-12-23 ユーザーの指示)。替える時は .man-doc の data-l だけを変える。
 * - 号機を足す時は LIST と PROC_KEYS、overview-data.js に足す。
 * ===================================================================== */
(function () {
  'use strict';

  var LIST = [
    { unitNo: 1, id: 'rbmk', code: 'NUC-01', shortJa: 'RBMK-1000', shortEn: 'RBMK-1000',
      subJa: '黒鉛減速沸騰軽水圧力管型 1000MWe', subEn: 'Graphite-Moderated Channel-Type Reactor (LWGR) (1000 MWe)' },
    { unitNo: 2, id: 'pwr', code: 'NUC-02', shortJa: 'PWR 412型', shortEn: 'PWR Model 412',
      subJa: '加圧水型原子炉 1150MWe級', subEn: 'Pressurized Water Reactor (1150 MWe)' },
    { unitNo: 3, id: 'bwr', code: 'NUC-03', shortJa: 'BWR-5', shortEn: 'BWR-5',
      subJa: '沸騰水型原子炉 1,098MWe級', subEn: 'Boiling Water Reactor (1,098 MWe)' },
    { unitNo: 4, id: 'bn800', code: 'NUC-04', shortJa: 'BN-800', shortEn: 'BN-800',
      subJa: 'ナトリウム冷却高速増殖炉 タンク型 3ループ 880MWe', subEn: 'Sodium-Cooled Fast Breeder Reactor, Pool Type (880 MWe)' },
    { unitNo: 5, id: 'candu6', code: 'NUC-05', shortJa: 'CANDU 6', shortEn: 'CANDU 6',
      subJa: '加圧重水炉 横置きカランドリア 728MWe', subEn: 'Pressurized Heavy Water Reactor (728 MWe)' },
    { unitNo: 6, id: 'vver1200', code: 'NUC-06', shortJa: 'VVER-1200', shortEn: 'VVER-1200',
      subJa: '加圧水型原子炉 AES-2006 4ループ 1200MWe', subEn: 'Pressurized Water Reactor AES-2006 (1200 MWe)' },
    { unitNo: 7, id: 'gthtr300', code: 'NUC-07', shortJa: 'GTHTR300', shortEn: 'GTHTR300',
      subJa: '高温ガス炉 ガスタービン直接サイクル 275MWe', subEn: 'HTGR with Direct Gas Turbine Cycle (275 MWe)' },
    { unitNo: 8, id: 'steam', code: 'THM-01', shortJa: 'N600-16.7/538/538', shortEn: 'N600-16.7/538/538',
      subJa: 'ドラム型ボイラ＋再熱蒸気タービン', subEn: 'Drum Boiler & Reheat Steam Turbine (600 MW)' },
    { unitNo: 9, id: 'gtcc', code: 'THM-02', shortJa: 'GTCC M701JAC', shortEn: 'GTCC M701JAC',
      subJa: '1軸 1-on-1 三重圧再熱コンバインドサイクル 840MW', subEn: 'Single-Shaft 1-on-1 Triple-Pressure Reheat CC (840 MW)' },
    { unitNo: 10, id: 'hydro', code: 'HYD-01', shortJa: '奥多々良木型 1932MW', shortEn: 'Okutataragi Type 1932MW',
      subJa: '立軸フランシス形ポンプ水車 6台（奥多々良木級）', subEn: '6-Unit Vertical Francis Pump-Turbine (1932 MW)' }
  ];

  // 手順書(tools/manual/)がある号機
  var PROC_KEYS = { pwr: true, bwr: true, rbmk: true, vver1200: true, gthtr300: true, candu6: true, bn800: true, steam: true, gtcc: true, hydro: true, hydro: true };
  // 英語版(tools/manual/build.js --en)がある号機。英語・ロシア語の画面では英語版を開く
  var EN_KEYS = { pwr: true, bwr: true, vver1200: true, candu6: true, gthtr300: true, bn800: true, rbmk: true, steam: true, gtcc: true, hydro: true };
  var DOCS = [
    ['overview', '概要|OVERVIEW'], ['emergency', '非常時運転手順書|EMERGENCY'], ['alarm', '警報処置手順書|ALARM RESPONSE'],
    ['quickstart', '起動・停止手順書|START / STOP'], ['manual', '運転技術規程|TECH STANDARDS'], ['guide', '操作説明|SIM GUIDE']
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function curLang(lang) {
    if (lang === 'en' || lang === 'ja') return lang;
    return (document.documentElement.lang || '').toLowerCase().indexOf('ja') === 0 ? 'ja' : 'en';
  }

  function findUnit(id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i];
    return LIST[0];
  }

  // 英語が書いてない値(数字と単位)は、記号だけ英語の形にする
  function autoEn(s) { return s.replace(/℃/g, '°C').replace(/約 ?/g, '~').replace(/、/g, ', ').replace(/〜/g, '–'); }
  // "日本語|English" → 重ねて置く 2 つの字。同じなら 1 つだけ
  function bi(s) {
    var p = String(s).split('|'), e = p.length > 1 ? p[1] : autoEn(p[0]);
    if (e === p[0]) return esc(e);
    return '<span class="bi"><span class="j" lang="ja">' + esc(p[0]) + '</span><span class="e" lang="en">' + esc(e) + '</span></span>';
  }

  function table(title, heads, widths, rows, cls) {
    return '<section class="ov-sec' + (cls ? ' ' + cls : '') + '"><h3 class="dttl">' + bi(title) + '</h3><table class="ov-tbl">' +
      '<colgroup>' + widths.map(function (w) { return '<col style="width:' + w + '%">'; }).join('') + '</colgroup>' +
      (heads ? '<thead><tr>' + heads.map(function (h) { return '<th>' + bi(h) + '</th>'; }).join('') + '</tr></thead>' : '') +
      '<tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + bi(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></section>';
  }
  function text(title, paras) {
    return '<section class="ov-sec"><h3 class="dttl">' + bi(title) + '</h3><div class="ov-txt">' + paras.map(function (p) { return '<p>' + bi(p) + '</p>'; }).join('') + '</div></section>';
  }
  function list(title, items) {
    return '<section class="ov-sec"><h3 class="dttl">' + bi(title) + '</h3><ul class="ov-txt">' + items.map(function (p) { return '<li>' + bi(p) + '</li>'; }).join('') + '</ul></section>';
  }

  function overviewHTML(id) {
    var o = window.PPSOverview && window.PPSOverview[id];
    if (!o) return '';
    var item = '項目|ITEM', set = '設定値|SETPOINT';
    return text('原理|HOW IT WORKS', o.prin) + text('系統と設備|SYSTEM', o.sys) +
      text('特徴|FEATURES', o.feat) + text('役割と運用|ROLE AND OPERATION', o.role) +
      list('長所|ADVANTAGES', o.pro) + list('短所|DISADVANTAGES', o.con) +
      table('実際の使用例|REAL PLANTS', null, [36, 64], o.ex) + text('歴史|HISTORY', o.hist) +
      table('事故とトラブルの記録|ACCIDENTS AND INCIDENTS', ['年月日|DATE', '発電所|PLANT', '何が起きたか|WHAT HAPPENED', '原因|CAUSE'], [10, 16, 37, 37], o.acc, 'full') +
      table('主要仕様|RATED DATA', [item, '値|VALUE'], [48, 52], o.spec) +
      table('運転中の制限|OPERATING LIMITS', [item, '制限|LIMIT'], [54, 46], o.lim) +
      table(o.trip[0], [item, o.trip[3] || set, o.trip[2] || '条件|CONDITION'], [46, 27, 27], o.trip[1]) +
      table(o.tt[0], [item, set, o.tt[1]], [46, 27, 27], o.tt[2]) +
      table('初期条件|INITIAL CONDITIONS', ['番号|NO.', '運転状態|STATE', '出力|OUTPUT', '圧力・温度など|PRESS. / TEMP.', '主な機器|EQUIPMENT'], [7, 22, 12, 19, 40], o.ic, 'full');
  }

  function docFile(id, doc, lang) { return 'docs/html/' + doc + '-' + id + (curLang(lang) === 'en' && EN_KEYS[id] ? '-en' : '') + '.html'; }
  // 今見ている文書の番号(言語を替えても同じ文書の初めを開くため)
  function docSpot(fr) {
    var d = null, id = ''; try { d = fr && fr.contentDocument; } catch (e) {}
    if (d) [].forEach.call(d.querySelectorAll('.page[id]'), function (p) { if (p.getBoundingClientRect().top < 40) id = p.id; });
    return id && id !== 'top' ? '#' + id : '';
  }
  function docFrame(id, doc, lang, spot) {
    return '<iframe class="man-frame" src="' + esc(docFile(id, doc, lang) + (spot || '')) + '" title="' + esc(doc) + '"></iframe>';
  }
  function bodyHTML(id, doc, lang) { return doc === 'overview' ? overviewHTML(id) : docFrame(id, doc, lang); }

  function renderUnitHTML(plantId, lang, opts) {
    var u = findUnit(plantId);
    return '<article class="man-doc" data-unit="' + esc(u.id) + '" data-l="' + curLang(lang) + '">' +
      '<header class="man-head"><span class="tagplate">' + esc(u.code) + '</span>' +
        '<h2>' + bi(u.unitNo + '号機 ' + u.shortJa + '|Unit ' + u.unitNo + ' ' + u.shortEn) + '</h2>' +
        '<p>' + bi(u.subJa + '|' + u.subEn) + '</p>' +
        (opts && opts.showLaunch ? '<button type="button" class="man-launch" data-man-launch="' + esc(u.id) + '">' + bi('この号機を起動|LAUNCH THIS UNIT') + '</button>' : '') +
      '</header>' +
      '<div class="man-docs">' + (PROC_KEYS[u.id] ? DOCS : DOCS.slice(0, 1)).map(function (k, i) {
        return '<button type="button" class="btn' + (i ? '' : ' on') + '" aria-pressed="' + (i ? 'false' : 'true') + '" data-man-doc="' + k[0] + '">' + bi(k[1]) + '</button>';
      }).join('') + '</div>' +
      '<div class="man-body" tabindex="0">' + overviewHTML(u.id) + '</div></article>';
  }

  // 今開いている文書と、送った位置を残したまま言語だけ替える。号機が違う時は false
  function setLang(root, plantId, lang) {
    var art = root.querySelector('.man-doc');
    if (!art || art.getAttribute('data-unit') !== findUnit(plantId).id) return false;
    var l = curLang(lang), was = art.getAttribute('data-l'), on = art.querySelector('[data-man-doc].on'), doc = on && on.getAttribute('data-man-doc'), id = art.getAttribute('data-unit');
    art.setAttribute('data-l', l);
    if (was !== l && doc && doc !== 'overview' && EN_KEYS[id]) { var body = art.querySelector('.man-body'); body.innerHTML = docFrame(id, doc, l, docSpot(body.querySelector('iframe'))); }
    return true;
  }

  // 文書の切り替え(概要・手順書 5 冊)
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-man-doc]') : null;
    var art = b && b.closest('.man-doc');
    if (!art) return;
    var doc = b.getAttribute('data-man-doc'), body = art.querySelector('.man-body');
    body.classList.toggle('doc', doc !== 'overview');
    body.innerHTML = bodyHTML(art.getAttribute('data-unit'), doc, art.getAttribute('data-l'));
    body.scrollTop = 0;
    art.querySelectorAll('[data-man-doc]').forEach(function (x) {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    });
  });

  // openModal: 号機の画面の「マニュアル」ボタン(viewport.js)から。中身は js/manwin.js の窓
  window.PPSManuals = {
    LIST: LIST, findUnit: findUnit, renderUnitHTML: renderUnitHTML, setLang: setLang, docFile: docFile, docSpot: docSpot,
    openModal: function () { if (window.PPSManWin) window.PPSManWin.menu(); }
  };

  /* 手順書の「確認」の欄のチェック(2026-12-26 ユーザーの指示)。押す・描くのは docs/html/proc.js。
   * 綴りごとに、付いている欄の番号(その綴りの何番目の欄か)を持つ。日英で同じ。部屋に入っている間は、ホストの物を全員で見る(js/multiplayer.js)。
   * メニューの「マニュアル」でも使うので、js/manwin.js からここへ移した(2026-12-27) */
  var CK = "pps-man-chk", chk = {}, chkRun = 0;
  function chkClean(o) {
    var r = {};
    if (o && typeof o === "object") Object.keys(o).forEach(function (d) { if (/^[a-z]+-[a-z0-9]+$/.test(d) && /^\d{1,3}(\.\d{1,3})*$/.test(o[d]) && o[d].length < 2000) r[d] = o[d]; });
    return r;
  }
  function chkShow() {
    try { sessionStorage.setItem(CK, JSON.stringify({ run: chkRun, c: chk })); } catch (e) {}
    draw();
  }
  function draw() {
    [].forEach.call(document.querySelectorAll("iframe"), function (f) { try { if (f.contentWindow.PPSChkDraw) f.contentWindow.PPSChkDraw(); } catch (e) {} });
  }
  try { var ck0 = JSON.parse(sessionStorage.getItem(CK)) || {}; chk = chkClean(ck0.c); chkRun = ck0.run || 0; } catch (e) {}
  addEventListener("storage", function (e) { if (e.key !== CK || !e.newValue) return; try { var o = JSON.parse(e.newValue); chkRun = o.run || 0; chk = chkClean(o.c); } catch (x) { return; } draw(); });   // 同じタブの中の、メニューと盤の枠(js/play-host.js)をそろえる
  window.PPSManChk = {
    list: function (d) { return chk[d] ? chk[d].split(".").map(Number) : []; },
    press: function (d, i, on) {   // 手順書の紙面で押した。部屋に入っている時は js/multiplayer.js が全員へ配る
      if (on === undefined) on = this.list(d).indexOf(i) < 0;
      if (window.PPSMP && PPSMP.sendCheck && PPSMP.sendCheck(d, i, on)) return;
      this.set(d, i, on);
    },
    set: function (d, i, on) {   // i は番号、または「0.3.5」のように並べた物(文書のチェックをまとめて消す時)
      if (!/^[a-z]+-[a-z0-9]+$/.test(d) || !/^\d{1,3}(\.\d{1,3})*$/.test(i)) return;
      var I = String(i).split(".").map(Number), L = this.list(d).filter(function (x) { return I.indexOf(x) < 0; }), n = {}; if (on) L = L.concat(I);
      n[d] = L.sort(function (a, b) { return a - b; }).join(".");
      chk = chkClean(Object.assign({}, chk, n));   // 空になった綴りは chkClean が落とす
      chkShow();
    },
    all: function () { return chk; },
    load: function (o) { o = chkClean(o); if (JSON.stringify(o) === JSON.stringify(chk)) return; chk = o; chkShow(); },
    run: function (id) { if (!id || id === chkRun) return; chkRun = id; chk = {}; chkShow(); }   // 別の部屋・ロビーへ戻った後は、まっさらから
  };
})();
