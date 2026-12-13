/* 2号機 PWR 見本用 配管操作拡張 (web/power-sim/preview/pwr/pwr-pipe-ext.js)
 * 既存の js/pwr-pipe.js (主蒸気・主給水・補助給水・加圧器/CVCS) を変更せず、
 * 第5区画「復水・補機冷却・安全系」を追加する。 */
(function () {
  'use strict';
  if (!window.PPPipeDef || !window.PPMimic) return;
  var C = PPMimic.C;
  var DEF = window.PPPipeDef;

  function pAuxSys(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    // 上段: 循環水・復水・真空破壊・MSR・SGBD
    m.box(30, 40, 140, 86, null, 2.5); tag('復水器', 100, 52, 'eq ca');
    dig('xvac', 'kPa', 56, 78, 86, 4, 1);
    p([[170, 62], [350, 62]], C.steam, 5);
    m.valve('vb', 250, 62, 'h'); tag('真空破壊弁', 250, 32, 'ca');
    tag('大気', 360, 56);

    p([[170, 102], [440, 102]], C.cond, 5, false, [[0, 0.5]]);
    m.arrow(176, 102, 'l', C.cond); tag('CST 補給', 446, 96);
    [0, 1, 2].forEach(function (i) {
      var y = 152 + i * 54;
      p([[100, 126], [100, y], [430, y]], C.cond, 5, false, [[1, 0.5]]);
      m.pump(180, y, 12, 'r'); tag('CP-' + (i + 1), 166, y + 18); m.lamp('xcp' + (i + 1), 210, y + 18);
      m.valve('cp' + (i + 1), 300, y, 'h'); tag('出口弁', 300, y - 26, 'ca');
    });
    p([[430, 152], [430, 260]], C.cond, 6);
    p([[430, 206], [490, 206]], C.cond, 6); m.arrow(500, 206, 'r', C.cond); tag('脱気器へ', 468, 224);

    // 右上: 循環水・MSR・SGBD
    [0, 1].forEach(function (i) {
      var y = 60 + i * 64;
      p([[560, y], [890, y]], C.cool, 6, false, [[0, 0.5]]);
      m.pump(640, y, 12, 'r'); tag('CWP-' + (i + 1), 620, y + 18); m.lamp('xcw' + (i + 1), 676, y + 18);
      m.valve('cw' + (i + 1), 760, y, 'h'); tag('吐出弁', 760, y - 26, 'ca');
    });
    p([[560, 204], [890, 204]], C.steam, 5);
    m.valve('msrV', 720, 204, 'h'); tag('MSR 加熱蒸気弁', 720, 174, 'ca');
    p([[560, 274], [890, 274]], C.feed, 5);
    m.valve('sgbdV', 720, 274, 'h'); tag('SG ブローダウン弁', 720, 244, 'ca');

    // 下段: RWST / サンプ再循環 / ACC / CCW・SW
    m.box(30, 360, 120, 86, null, 2.5); tag('RWST', 90, 372, 'eq ca'); dig('xrwst', '%', 52, 404, 76, 3, 1);
    m.box(30, 480, 120, 86, null, 2.5); tag('CV サンプ', 90, 492, 'eq ca'); dig('xsump', '%', 52, 524, 76, 3, 1);
    p([[150, 402], [430, 402]], C.boron, 6);
    m.valve('rwstV', 280, 402, 'h'); tag('RWST 吸込弁', 280, 372, 'ca');
    p([[150, 522], [430, 522]], C.boron, 6);
    m.valve('sumpV', 280, 522, 'h'); tag('サンプ再循環弁', 280, 492, 'ca');
    p([[430, 402], [430, 522]], C.boron, 7);
    p([[430, 462], [510, 462]], C.boron, 7); m.arrow(520, 462, 'r', C.boron); tag('SI / CVS へ', 466, 480);

    // 右下: 蓄圧注入タンク ACC & 補機冷却水 CCW / SW
    m.box(560, 360, 110, 80, null, 2.5); tag('ACC ×4', 615, 372, 'eq ca'); dig('xacc', 'MPa', 575, 404, 80, 3, 2);
    p([[670, 400], [890, 400]], C.boron, 6);
    m.valve('accV', 780, 400, 'h'); tag('ACC 隔離弁', 780, 370, 'ca');
    p([[560, 500], [890, 500]], C.cool, 6);
    m.valve('ccwV', 720, 500, 'h'); tag('CCW 隔離弁', 720, 470, 'ca');
    dig('xccw', '℃', 810, 486, 74, 3, 1);
    p([[560, 574], [890, 574]], C.cool, 6);
    m.valve('swV', 720, 574, 'h'); tag('SW 海水弁', 720, 544, 'ca');
  }

  DEF.pages.push({
    name: '復水・補機・安全系', plate: '25-21', grp: 'R', dialTitle: '補機・安全系', build: pAuxSys, ma: [],
    dials: [
      ['xvac', '復水器真空', { max: 100, major: 20, minor: 4, div: 1, unit: 'kPa' }, 'kPa', 4, 1],
      ['xrwst', 'RWST 水位', { max: 100, major: 20, minor: 4, div: 1, unit: '%' }, '%', 3, 1],
      ['xacc', 'ACC 圧力', { max: 6, major: 1, minor: 5, div: 1, unit: 'MPa' }, 'MPa', 3, 2],
      ['xccw', 'CCW 温度', { max: 80, major: 20, minor: 4, div: 1, unit: '℃' }, '℃', 3, 1]
    ]
  });

  var origValues = DEF.values;
  DEF.values = function (st, sim, n) {
    var o = origValues(st, sim, n);
    var bop = window.__pwrBop;
    if (!bop) return o;
    var bs = bop.getState();
    o.d.xvac = bs.cond.vac.toFixed(1);
    o.d.xrwst = bs.safe.rwstPct.toFixed(1);
    o.d.xsump = bs.safe.sumpPct.toFixed(1);
    o.d.xacc = bs.safe.accPressMPa.toFixed(2);
    o.d.xccw = bs.safe.ccwTempC.toFixed(1);
    o.dial.xvac = bs.cond.vac;
    o.dial.xrwst = bs.safe.rwstPct;
    o.dial.xacc = bs.safe.accPressMPa;
    o.dial.xccw = bs.safe.ccwTempC;
    ['vb', 'cp1', 'cp2', 'cp3', 'cw1', 'cw2', 'msrV', 'sgbdV', 'rwstV', 'sumpV', 'accV', 'ccwV', 'swV'].forEach(function (k) {
      o.v[k] = { pos: bs.xv[k] || 0 };
    });
    for (var i = 0; i < 3; i++) o.s['xcp' + (i + 1)] = { on: !!bs.cp[i].run };
    for (var j = 0; j < 2; j++) o.s['xcw' + (j + 1)] = { on: !!bs.cond.cw[j].run };
    return o;
  };

  var origTap = DEF.tap;
  DEF.tap = function (id, sim) {
    var bop = window.__pwrBop;
    if (bop && id in bop.xv) {
      bop.act('xv-' + id);
      return true;
    }
    return origTap ? origTap(id, sim) : false;
  };
})();
