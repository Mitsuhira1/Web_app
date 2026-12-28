/* 2号機 PWR 配管操作拡張: 第5区画「復水・補機・安全系」(25-21)。案B ワイド高密度ミミック(1264×400) + 下段記録計・弁状態・40×40条件灯。 */
(function () {
  'use strict';
  if (!window.PPPipeDef || !window.PPMimic) return;
  var C = PPMimic.C;
  var DEF = window.PPPipeDef;
  var EN = {
    '復水・補機・安全系': 'COND / AUX / SAFE', '復水・安全系': 'COND / SAFE', '補機・安全系': 'AUX / SAFETY',
    '復水器・復水ポンプ': 'CONDENSER / CP', '循環水・MSR・ブローダウン': 'CW / MSR / SGBD', '安全注入・蓄圧・補機冷却': 'SI / ACC / CCW',
    '真空破壊弁': 'VAC BREAKER', '大気': 'ATM', 'CST 補給': 'CST MAKEUP', '脱気器へ': 'TO DEAERATOR',
    'MSR 加熱蒸気弁': 'MSR STM V', 'SG ブローダウン弁': 'SGBD V', 'CV サンプ': 'CV SUMP',
    'RWST 吸込弁': 'RWST SUCT V', 'サンプ再循環弁': 'SUMP RECIRC V', 'SI / CVS へ': 'TO SI / CVS',
    'ACC 隔離弁': 'ACC ISOL V', 'CCW 隔離弁': 'CCW ISOL V', 'SW 海水弁': 'SW VALVE',
    '復水器真空': 'COND VAC', 'RWST 水位': 'RWST LVL', 'ACC 圧力': 'ACC PRESS', 'CCW 温度': 'CCW TEMP',
    '補機・安全系 記録計': 'AUX / SAFE REC', '弁 状態・補機条件': 'VALVES / AUX',
    'MSR へ': 'TO MSR', 'SG から': 'FROM SG', '復水器へ': 'TO CONDENSER', '取水': 'INTAKE', '真空 正常': 'VAC OK', 'RWST 正常': 'RWST OK', 'ACC 待機': 'ACC RDY', 'CCW 通水': 'CCW OPEN', 'SW 通水': 'SW OPEN', 'MSR 加熱': 'MSR ON'
  };
  if (typeof I18N !== 'undefined') Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== 'undefined' && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function pAuxSys(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag('復水器・復水ポンプ', 12, 6, 'sec'); tag('循環水・MSR・ブローダウン', 434, 6, 'sec'); tag('安全注入・蓄圧・補機冷却', 856, 6, 'sec');

    // 左: 復水器・真空破壊弁・CP 1〜3
    m.box(24, 48, 152, 82, null, 2.5);
    tag('復水器', 100, 54, 'eq ca'); note('真空', 56, 74); dig('xvac', 'kPa', 56, 88, 88, 4, 1);
    p([[356, 68], [176, 68]], C.air, 4); m.arrow(356, 68, 'l', C.air);
    m.valve('vb', 268, 68, 'h', false, 9); tag('真空破壊弁', 268, 38, 'ca'); tag('大気', 374, 62);
    // CST 補給: 復水器へ向かう左向き流れ(中間矢印と入口矢印の向きを統一)
    p([[338, 108], [176, 108]], C.cond, 5, false, [[0, 0.5]]);
    m.arrow(346, 108, 'l', C.cond); tag('CST 補給', 360, 102);

    [0, 1, 2].forEach(function (i) {
      var y = 186 + i * 74;
      p([[92, 130], [92, y], [326, y]], C.cond, 5, false, [[1, 0.72]]);
      m.pump(162, y, 13, 'r'); tag('CP-' + (i + 1), 148, y + 18); m.lamp('xcp' + (i + 1), 194, y + 20);
      m.valve('cp' + (i + 1), 260, y, 'h', false, 9); tag('出口弁', 260, y - 28, 'ca');
    });
    p([[326, 186], [326, 334]], C.cond, 6);
    p([[326, 260], [398, 260]], C.cond, 6); m.arrow(408, 260, 'r', C.cond); tag('脱気器へ', 334, 274);

    // 中: 循環水 CWP 1〜2 + MSR + SGBD
    [0, 1].forEach(function (i) {
      var y = 84 + i * 74;
      p([[452, y], [810, y]], C.cw, 7, false, [[0, 0.75]]);
      m.arrow(446, y, 'r', C.cw); m.arrow(824, y, 'r', C.cw); if (!i) { tag('取水', 448, y - 28); tag('復水器へ', 836, y - 28, 'ra'); }
      m.pump(544, y, 14, 'r'); tag('CWP-' + (i + 1), 524, y + 20); m.lamp('xcw' + (i + 1), 580, y + 22);
      m.valve('cw' + (i + 1), 690, y, 'h', false, 9); tag('吐出弁', 690, y - 28, 'ca');
    });
    p([[452, 248], [810, 248]], C.steam, 6, false, [[0, 0.75]]);
    m.arrow(446, 248, 'r', C.steam); m.arrow(824, 248, 'r', C.steam); tag('主蒸気から', 448, 220); tag('MSR へ', 836, 220, 'ra');
    m.valve('msrV', 632, 248, 'h', false, 9); tag('MSR 加熱蒸気弁', 632, 218, 'ca');
    p([[452, 332], [810, 332]], C.feed, 6, false, [[0, 0.75]]);
    m.arrow(446, 332, 'r', C.feed); m.arrow(824, 332, 'r', C.feed); tag('SG から', 448, 304); tag('復水器へ', 836, 304, 'ra');
    m.valve('sgbdV', 632, 332, 'h', false, 9); tag('SG ブローダウン弁', 632, 302, 'ca');

    // 右: RWST / CV サンプ / ACC / CCW / SW
    m.box(864, 48, 108, 66, null, 2.2);
    tag('RWST', 918, 54, 'eq ca'); dig('xrwst', '%', 882, 82, 72, 3, 1);
    p([[972, 82], [1160, 82]], C.boron, 5, false, [[0, 0.72]]);
    m.valve('rwstV', 1064, 82, 'h', false, 8); tag('RWST 吸込弁', 1064, 54, 'ca');

    m.box(864, 134, 108, 66, null, 2.2);
    tag('CV サンプ', 918, 140, 'eq ca'); dig('xsump', '%', 882, 168, 72, 3, 1);
    p([[972, 168], [1160, 168]], C.boron, 5, false, [[0, 0.72]]);
    m.valve('sumpV', 1064, 168, 'h', false, 8); tag('サンプ再循環弁', 1064, 140, 'ca');
    p([[1160, 82], [1160, 168]], C.boron, 6);
    p([[1160, 125], [1234, 125]], C.boron, 6); m.arrow(1244, 125, 'r', C.boron); tag('SI / CVS へ', 1240, 138, 'ra');

    m.box(864, 222, 108, 64, null, 2.2);
    tag('ACC ×4', 918, 228, 'eq ca'); dig('xacc', 'MPa', 878, 256, 80, 3, 2);
    p([[972, 254], [1234, 254]], C.boron, 6, false, [[0, 0.75]]);
    m.arrow(1244, 254, 'r', C.boron); tag('低温側へ', 1240, 230, 'ra');
    m.valve('accV', 1094, 254, 'h', false, 8); tag('ACC 隔離弁', 1094, 226, 'ca');

    p([[864, 316], [1234, 316]], C.cool, 6, false, [[0, 0.2]]);
    m.arrow(864, 316, 'r', C.cool); m.arrow(1244, 316, 'r', C.cool); tag('CCW 冷却器から', 860, 326); tag('補機へ', 1240, 326, 'ra');
    m.valve('ccwV', 1030, 316, 'h', false, 8); tag('CCW 隔離弁', 1030, 288, 'ca');
    note('CCW 温度', 1138, 272); dig('xccw', '℃', 1138, 285, 78, 3, 1);

    p([[864, 370], [1234, 370]], C.cw, 6, false, [[0, 0.2]]);
    m.arrow(864, 370, 'r', C.cw); m.arrow(1244, 370, 'r', C.cw); tag('取水', 860, 380); tag('放水', 1240, 380, 'ra');
    m.valve('swV', 1030, 370, 'h', false, 8); tag('SW 海水弁', 1030, 342, 'ca');
  }

  DEF.pages.push({
    name: '復水・補機・安全系', short: '復水・安全系', plate: '25-21', grp: 'R', dialTitle: '補機・安全系', build: pAuxSys, ma: [], seams: [424, 846],
    dials: [
      ['xvac', '復水器真空', { max: 100, major: 20, minor: 4, div: 1, unit: 'kPa' }, 'kPa', 4, 1],
      ['xrwst', 'RWST 水位', { max: 100, major: 20, minor: 4, div: 1, unit: '%' }, '%', 3, 1],
      ['xacc', 'ACC 圧力', { max: 6, major: 1, minor: 5, div: 1, unit: 'MPa' }, 'MPa', 3, 2],
      ['xccw', 'CCW 温度', { max: 80, major: 20, minor: 4, div: 1, unit: '℃' }, '℃', 3, 1]
    ],
    rec: { title: '補機・安全系 記録計', plate: '25-29', series: [
      ['xvac', '復水器真空', 0, 100, '#b8321f', 'kPa'], ['xrwst', 'RWST 水位', 0, 100, '#27407e', '%'],
      ['xacc', 'ACC 圧力', 0, 6, '#2f7a3e', 'MPa'], ['xccw', 'CCW 温度', 0, 80, '#8a5a14', '℃']
    ] },
    valves: [['vb', '真空破壊弁'], ['rwstV', 'RWST 吸込弁'], ['sumpV', 'サンプ再循環弁'], ['accV', 'ACC 隔離弁'], ['ccwV', 'CCW 隔離弁'], ['swV', 'SW 海水弁']],
    lamps: [['vacOk', '真空 正常', 'gn'], ['rwstOk', 'RWST 正常', 'gn'], ['accRdy', 'ACC 待機', 'gn'], ['ccwOn', 'CCW 通水', 'rd'], ['swOn', 'SW 通水', 'rd'], ['msrOn', 'MSR 加熱', 'am']],
    rightTitle: '弁 状態・補機条件', rightPlate: '25-25',
    secValves: ['vb', 'cp1', 'cp2', 'cp3', 'cw1', 'cw2', 'msrV', 'sgbdV', 'rwstV', 'sumpV', 'accV', 'ccwV', 'swV']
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
      var gt = bs.xvT && bs.xvT[k] != null ? bs.xvT[k] : null;
      o.v[k] = { pos: bs.xv[k] || 0, go: gt };
    });
    for (var i = 0; i < 3; i++) o.s['xcp' + (i + 1)] = { on: !!bs.cp[i].run };
    for (var j = 0; j < 2; j++) o.s['xcw' + (j + 1)] = { on: !!bs.cond.cw[j].run };
    o.ind = o.ind || {};
    o.ind.vacOk = bs.cond.vac >= 60;
    o.ind.rwstOk = bs.safe.rwstPct >= 25;
    o.ind.accRdy = (bs.xv.accV || 0) > 0.5 && bs.safe.accPressMPa > 2.5;
    o.ind.ccwOn = (bs.xv.ccwV || 0) > 0.5;
    o.ind.swOn = (bs.xv.swV || 0) > 0.5;
    o.ind.msrOn = (bs.xv.msrV || 0) > 0.5;
    return o;
  };

  var origCmd = DEF.cmd;
  DEF.cmd = function (id, op, sim) {
    var bop = window.__pwrBop;
    if (bop && id in bop.xv) {
      var res = bop.act('xv-' + id + '-' + op);
      return typeof res === 'string' ? res : null;
    }
    if (origCmd) return origCmd(id, op, sim);
    if (sim && sim.pv && sim.pv[id]) {
      if (op === 'open') return sim.valveCmd(id, true);
      if (op === 'close') return sim.valveCmd(id, false);
      if (op === 'stop' && sim.valveStop) return sim.valveStop(id);
    }
    return null;
  };
  var origInfo = DEF.valveInfo;
  DEF.valveInfo = function (id, st, sim) {
    var bop = window.__pwrBop;
    if (bop && bop.xvInfo && id in bop.xv) return bop.xvInfo(id);
    return origInfo ? origInfo(id, st, sim) : (sim && sim.pvInfo ? sim.pvInfo(id) : null);
  };
  var origTap = DEF.tap;
  DEF.tap = function (id, sim, op) {
    var bop = window.__pwrBop;
    if (bop && id in bop.xv) {
      bop.act(op ? ('xv-' + id + '-' + op) : ('xv-' + id));
      return true;
    }
    return origTap ? origTap(id, sim, op) : false;
  };
})();
