/* 電動機・弁の「動いている途中」(全号機共通。2026-12-26)
 * ユーザーの指示「ボタンを押すと起動中の概念がなく、一瞬で表示が変わる不具合のあるボタンがある。全面的に見直して」「起動音もない」
 *   「連打したときにもバグなく、起動中の計算が入るようにする必要がある」。
 *
 * 計算: 押した時に変わるのは「指令」だけ。機器の位置 s(0〜1)は時間をかけて動く。
 *  - 電動機(m): 高圧の物は js/motor-bus.js の回転(電圧と負荷で加速が決まる)をそのまま使う。低圧の小さい物は t 秒で一定に回り上がる。
 *    流量・熱は回転に比例して増減する(2026-12-27 ユーザーの指示「瞬間で起動するのは例外なく絶対NG」「流量は音に合わせて」)。止めた時も、惰性で回り下がる間に減っていく。
 *  - 弁(v): t 秒で全開⇔全閉。流量は開度に比例する。
 *  各号機の式は PPDrive.f(入れ物, 名前) で 0〜1 の割合(台数で持つ物は、その合計)を受け取って掛ける。「運転 ? 量 : 0」と書かない(前は回転が 85% に届いた時に急に全量が出ていた)。
 *  油圧が立ったか・電源があるか、のような「有る・無い」の判定だけは、半分を越えたかで見る。
 *  s は指令の向きへ動くだけなので、途中で何度押し直しても、今の位置から動き続ける(時間を飛ばさない・二重に数えない)。
 * 計算に見せる方法: 号機の step の間だけ、指令の変数を途中の値に置き換え、終わったら指令に戻す(各号機の式は変えない)。
 *  step の中で号機が指令を書き換えた時(保護で止めた・自動で起動した)は、その値を残す。
 * 表示: 途中の間、行き先の押ボタンを点滅させ(class "mv")、もう一方は消す("mvo")。音: 動き始めに遮断器と起動・停止の音(js/sound.js の dev)。 */
(function (global) {
  'use strict';
  var THR = 0.5;
  var ST = new WeakMap(), OWN = [];   // 持ち主(BOP・エンジン・4〜7号機の補機) → 機器ごとの状態

  function P(path) {   // "safe.ccw.0.run" → [入れ物, 名前]。"fc."・"tb." は各号機の置き場所の違いを吸う
    var p = path.split('.');
    return function (b) {
      var o = b, i = 0;
      if (p[0] === 'fc') { o = b._fc ? b._fc.state : (b.fc || (b.cond ? b : null)); i = 1; }
      else if (p[0] === 'tb') { o = b._tb ? b._tb.state : (b.tb || b); i = 1; }
      for (; o && i < p.length - 1; i++) o = o[p[i]];
      return o && p[i] in o ? [o, p[i]] : null;
    };
  }
  // 1 台 { k: 名前(motor-bus の id と同じなら、その回転を使う), r: 指令の場所, kind, t: 秒, act: [起動, 停止] の data-bact, ids: 主操作盤のボタン }
  function D(k, path, kind, t, act, ids, o) {
    var d = { k: k, r: typeof path === 'string' ? P(path) : path, kind: kind, t: t, act: act || null, ids: ids || null };
    if (o) for (var i in o) d[i] = o[i];
    return d;
  }
  function A(b, n, s) { s = s || ['start', 'stop']; n = n == null ? '' : '-' + n; return [b + '-' + s[0] + n, b + '-' + s[1] + n]; }
  var OO = ['on', 'off'], OC = ['open', 'close'];
  function seq(n, f) { var L = []; for (var i = 0; i < n; i++) L.push(f(i)); return L; }

  // 復水・循環水・補給水・真空・タービン補機(どの号機にもある)
  function common(ncp, ncw, vb) {
    var L = seq(ncp, function (i) { return D('cp' + (i + 1), 'fc.cp.' + i + '.run', 'm', 7, A('cp', i + 1)); })
      .concat(seq(ncw, function (i) { return D('cw' + (i + 1), 'fc.cond.cw.' + i + '.run', 'm', 12, A('cw', i + 1)); }))
      .concat(seq(2, function (i) { return D('mu' + (i + 1), 'fc.mu.' + i + '.run', 'm', 2, A('mu', i + 1)); }));
    L.push(D('dw', 'fc.dw.run', 'm', 5, A('dw')), D('vp', 'fc.cond.vp', 'm', 6, A('vp')));
    if (vb !== false) L.push(D('vb', 'fc.cond.vbOpen', 'v', 8, A('vb', null, OC)));
    return L;
  }
  function turb(m) {   // m: 4〜7号機(入れ物の形が違う)
    return [D('lube', m ? 'lube.run' : 'tb.lube', 'm', 3, A('lube')), D('ehc', m ? 'ehc.run' : 'tb.ehc', 'm', 3, A('ehc')),
      D('tdrain', m ? 'drainOpen' : 'tb.drainOpen', 'v', 10, A('tdrain', null, OC)), D('auxst', m ? 'auxSt' : 'tb.auxSt', 'v', 12, A('auxst', null, OC)),
      D('gland', m ? 'gland.run' : 'tb.gland', 'v', 10, A('gland')), D('tgear', m ? 'tgear' : 'tb.tgear', 'm', 4, A('tgear', null, OO))];
  }
  var AB2 = function (k, path, t, act, ids) { return seq(2, function (i) { return D(k + (i + 1), path.replace('#', i), 'm', t, A(act || k, i + 1), ids && [ids[0] + i, ids[1] + i]); }); };
  function rpm(k, get, rated, act, ids) { return D(k, null, 'r', 0, act, ids, { v: function (b) { var g = get(b); return g ? [g[0], g[1] / rated] : null; }, rot: !/^(edg|pcfs)/.test(k) }); }

  // 4〜6号機の主給水ポンプ 3 台
  function fwp() { return seq(3, function (i) { return D('fw' + (i + 1), 'fwOn.' + i, 'm', 12, ['fwp-on-' + (i + 1), 'fwp-off-' + (i + 1)], ['fwpOn' + i, 'fwpOff' + i]); }); }
  var DEV = {
    pwr: [].concat(
      seq(3, function (i) { return D('cp' + (i + 1), 'cp.' + i + '.run', 'm', 7, A('cp', i + 1)); }), seq(3, function (i) { return D('cw' + (i + 1), 'cond.cw.' + i + '.run', 'm', 12, A('cw', i + 1)); }),
      AB2('mu', 'mu.#.run', 2), [D('dw', 'dw.run', 'm', 5, A('dw')), D('vp', 'cond.vp', 'm', 6, A('vp')), pvb('vb', A('vb', null, OC))], turb(),
      AB2('ccw', 'safe.ccw.#.run', 4), AB2('sw', 'safe.sw.#.run', 6),
      seq(2, function (i) { return rpm('edg' + (i + 1), function (b) { var g = b.safe.edg[i]; return [g.run, g.rpm]; }, 900, A('edg', i + 1)); }),
      [D('smfp', 'mfwStartPump', 'm', 10, A('smfp')), D('si', 'sim.siCmd', 'm', 5, A('si'), ['siOn', 'siOff']), D('rhr', 'sim.rhrCmd', 'm', 4, A('rhr'), ['rhrOn', 'rhrOff']), D('cvs', 'sim.cvsCmd', 'm', 5, A('cvs'), ['cvsOn', 'cvsOff'])],
      seq(2, function (i) { return D('mfw' + (i + 1), 'sim.mfwCmd.' + i, 'm', 15, A('mfw', i + 1), ['fwOn' + i, 'fwOff' + i]); }),
      seq(2, function (i) { return rpm('afw' + (i + 1), function (b) { var s = b.sim; return s.afwF && s.afwElecRun ? [s.afwElecRun[i], s.afwF[i]] : null; }, 1, null, ['fwOn' + (i + 2), 'fwOff' + (i + 2)]); }),
      [D('chg', 'sim.chgPumpOn', 'm', 4, null, ['chgOn', 'chgOff']),         D('spr', null, 'r', 0, null, ['sprOpen', 'sprClose'], { v: function (b) { var s = b.sim; return s.sprMan < 0 ? null : [!!s.sprMan, s.pzrSprayFrac]; } }),
        pvb('sgbdV', A('sgbd', null, OC)), pvb('msrV', A('msr', null, OO)), D('lph', 'lphOn', 'v', 20, A('lph', null, OO)), D('hph', 'hphOn', 'v', 20, A('hph', null, OO)),
        pvb('accV', A('acc', null, OC)), D('hepa', 'vent.damperOpen', 'v', 8, A('hepa', null, OC)), D('h2rec', 'vent.h2Recomb', 'm', 4, A('h2rec', null, OO))]),
    bwr: [].concat(common(3, 3), turb(),
      seq(3, function (i) { return D('rfp' + (i + 1), 'sim.feedPumpOn.' + i, 'm', i === 2 ? 10 : 15, A('rfp', i + 1), ['fwStart' + i, 'fwStop' + i], i === 2 ? { mb: 'rfpC' } : null); }),
      seq(2, function (i) { return D('crd' + (i + 1), 'sim.crdPumpOn.' + i, 'm', 2, A('crd', i + 1), ['crdStart' + i, 'crdStop' + i]); }),
      seq(2, function (i) { return rpm('recirc' + (i + 1), function (b) { var s = b.sim, on = s.pumpOn && s.pumpOn[i] && !s.pumpTripped, g = on ? Math.max(0.05, s.pumpFast && s.pumpFast[i] === false ? s.def.recircLowSpeed : s.pumpCmd) : 1; return s.pumpSpd ? [on, s.pumpSpd[i] / g] : null; }, 1, A('recirc', i + 1), ['rcStart' + i, 'rcStop' + i]); }),
      AB2('rwcu', 'rwcu.pumps.#.run', 3), AB2('rhr', 'rhr.pumps.#.run', 5), AB2('rcw', 'safe.rcw.#.run', 4), AB2('rsw', 'safe.rsw.#.run', 6), 
      seq(2, function (i) { return D('sjae' + (i + 1), 'og.sjae.' + i + '.run', 'v', 10, A('sjae', i + 1)); }),
      seq(3, function (i) { return rpm('edg' + (i + 1), function (b) { var g = b.safe.edg[i]; return g && [g.run, g.rpm]; }, 900, A('edg', i + 1)); }),
      ['hpcs', 'lpcs', 'slc'].map(function (k) { return rpm(k, function (b) { var s = b.sim; return s.eccF ? [!!s[k + 'On'], s.eccF[k]] : null; }, 1, [k + '-toggle', null], [k + 'Btn', null]); }),
      [D('sgts', 'sgts.run', 'm', 6, A('sgts')), D('sdv', 'nis.sdvDrainOpen', 'v', 6, A('sdv', null, OC)), D('lph', 'lphOn', 'v', 20, A('lph', null, OO)), D('hph', 'hphOn', 'v', 20, A('hph', null, OO)), D('msr', 'msr.on', 'v', 20, A('msr', null, OO)),
        D('ogrec', 'og.recombOn', 'v', 10, A('og-rec', null, OO)), D('hwc', 'og.hwcOn', 'v', 8, A('hwc', null, OO)), D('n2', 'pcv.n2Makeup', 'v', 8, A('n2-makeup', null, OO)), D('pcvv', 'pcv.ventOpen', 'v', 10, A('pcv-vent', null, OC))]),
    steam: [].concat(common(3, 3), turb(), AB2('paf', 'coal.paf.#.run', 18),
      seq(4, function (i) { var n = ['idfA', 'idfB', 'fdfA', 'fdfB'][i]; return D(n, 'sim.fans.' + n, 'm', 25, A(n.slice(0, 3), n.slice(3)), ['b' + n.charAt(0).toUpperCase() + n.slice(1), 'b' + n.charAt(0).toUpperCase() + n.slice(1) + 'x']); }),
      seq(2, function (i) { return D('bfp' + (i + 1), 'sim.bfpCmd.' + i, 'm', 15, A('bfp', i + 1), ['bBfp' + 'AB'[i], 'bBfp' + 'AB'[i] + 'x']); }),
      seq(2, function (i) { return D('gah' + (i + 1), 'coal.gah.run.' + i, 'm', 8, A('gah', i + 1)); }),
      seq(3, function (i) { return D('fgdcp' + (i + 1), 'aqcs.fgd.circPumps.' + i + '.run', 'm', 6, A('fgd-cp', i + 1)); }),
      [D('mbfp', 'sim.mdbfpRunning', 'm', 10, A('mbfp')), D('conv', 'coal.conveyorOn', 'm', 6, A('conv', null, OO)), D('po4', 'boiler.po4PumpOn', 'm', 2, A('po4', null, OO)), D('avt', 'boiler.avtPumpOn', 'm', 2, A('avt', null, OO)),
        D('cbd', 'boiler.cbdOpen', 'v', 10, A('cbd', null, OC)), D('lph', 'sim.lpHeaterOn', 'v', 20, A('lph', null, OO), ['bLpH', 'bLpHx']), D('hph', 'sim.hpHeaterOn', 'v', 20, A('hph', null, OO), ['bHpH', 'bHpHx']),
        D('stator', 'statorCoolOn', 'm', 4, A('stator', null, OO)), D('oxb', 'aqcs.fgd.oxBlowerOn', 'm', 6, A('fgd-ox', null, OO)), D('ash', 'aqcs.esp.ashEvacOn', 'm', 4, A('ash-evac', null, OO))]),
    gtcc: [].concat(common(2, 2), turb(), AB2('bfp', 'bfp.#.run', 10), AB2('ccw', 'aux.ccw.#.run', 3),
      seq(2, function (i) { return D('oil' + i, 'sim.oilPumpOn.' + i, 'm', 3, null, ['btnOil' + 'AB'[i] + 'Start', 'btnOil' + 'AB'[i] + 'Stop']); }),
      [rpm('edg', function (b) { var g = b.aux.edg; return [g.run, g.rpm]; }, 1500, A('edg')), D('antiice', 'gt.antiIceOn', 'v', 10, A('anti-ice', null, OO)), D('fog', 'gt.foggingOn', 'm', 4, A('fog', null, OO)),
        D('fgh', 'gt.fghOn', 'v', 10, A('fgh', null, OO)), D('tca', 'gt.tcaOn', 'v', 10, A('tca', null, OO)), D('stack', 'hrsg.stackDamperOpen', 'v', 15, A('stack', null, OC)), D('cbd', 'hrsg.cbdOpen', 'v', 10, A('cbd', null, OC))]),
    hydro: [].concat(AB2('opu', 'aux.opu.pumps.#.run', 2), AB2('cmp', 'aux.air.cmp.#.run', 2), AB2('cw', 'aux.cw.pumps.#.run', 3), AB2('sump', 'aux.sump.pumps.#.run', 2),
      [rpm('edg', function (b) { var g = b.aux.edg; return [g.run, g.rpm]; }, 900, A('edg'))]),
    // 4〜7号機: エンジンの中の機器(sim)と、画面側の補機(m710)に分かれる
    bn800: fwp().concat([D('cw', 'cwOn', 'm', 12, null, ['cwOn', 'cwOff'])]).concat(
      seq(3, function (i) { return rpm('p1' + i, function (s) { return [s.pumpOn[i], s.pumpOn[i] ? s.pumpRpm[i] / Math.max(1, s.pumpRpmSet[i]) : s.pumpRpm[i] / 970]; }, 1, A('p1', i)); }),
      seq(3, function (i) { return rpm('p2' + i, function (s) { return [s.pump2On[i], s.pump2On[i] ? s.pump2Rpm[i] / Math.max(1, s.pump2RpmSet[i]) : s.pump2Rpm[i] / 1000]; }, 1, A('p2', i)); }),
      seq(3, function (i) { return D('pony' + i, 'ponyOn.' + i, 'm', 4, A('pony', i, OO)); }), seq(2, function (i) { return D('ahx' + i, 'ahx.' + i, 'v', 10, A('ahx', i, OO)); }),
      [pvb('arSupV', A('ar-sup', null, OC)), pvb('arVntV', A('ar-vent', null, OC)), vbv()]),
    candu6: fwp().concat([D('cw', 'cwOn', 'm', 12, null, ['cwOn', 'cwOff']), D('sdc', 'sdcOn', 'm', 4, A('sdc', null, OO)),
      D('mssv', 'mssvOpen', 'v', 3, A('ms', null, OC)), D('pur', 'purifyOn', 'v', 8, A('pur', null, OO)), D('poi', 'poisonOn', 'v', 5, A('poi', null, OO)), vbv()]).concat(
      seq(4, function (i) { return rpm('htp' + i, function (s) { return [s.pumpOn[i], s.pumpRpm[i]]; }, 1790, A('htp', i)); })),
    vver1200: fwp().concat([D('cw', 'cwOn', 'm', 12, null, ['cwOn', 'cwOff']), D('rhr', 'rhrOn', 'm', 5, A('rhr', null, OO)), D('afw', 'auxFeed', 'm', 5, A('aux', null, OO)), vbv(), pvb('ge1', ['ge-norm', 'ge-iso'])]).concat(
      seq(4, function (i) { return pvb('bzok' + (i + 1), A('ms', i, OC)); }),
      seq(4, function (i) { return rpm('gcn' + i, function (s) { return [s.pumpOn[i], s.pumpRpm[i]]; }, 1000, A('gcn', i)); })),
    // 送風機: wait = 起動の順番待ち(前の台が回り上がるまで点滅して待つ)。主操作盤の「起動」「停止」は 4 台まとめて
    gthtr300: [D('scs', 'scs', 'm', 10, A('scs', null, OO), ['scsOn', 'scsOff'])].concat(seq(4, function (i) { return D('pcf' + (i + 1), 'fanOn.' + i, 'm', 15, A('fan', i + 1), null, { mb: 'fan' + (i + 1), wait: function (s) { return !!(s.fanReq && s.fanReq[i]); } }); }),
      [rpm('pcfs', function (s) { var n = 0, w = 0, i; for (i = 0; i < 4; i++) { n += f(s.fanOn, i); if (s.fanOn[i] || s.fanReq && s.fanReq[i]) w++; } return [w > 0, w ? n / w : n]; }, 1, null, ['fnUp', 'fnDn'])]),
    // 1号機: ポンプの回り上がりは js/rbmk-bop.js が持っている。無かった物だけ足す('s' は始動・停止の音だけ)
    rbmk: [D('dw', 'dw.run', 'm', 5, A('dw')), D('cg', 'cg.run', 'm', 8, A('cg')), D('tdrain', 'tb.drainOpen', 'v', 10, A('tdrain', null, OC)), D('auxst', 'tb.auxSt', 'v', 12, A('auxst', null, OC)),
      D('hepa', 'hepa.open', 'v', 8, A('hepa', null, OC)), D('hepab', 'hepa.byp', 'v', 8, A('hepa-byp', null, OC)),
      D('mu1', 'mu.0.run', 's'), D('mu2', 'mu.1.run', 's'), D('lube', 'tb.lube', 's'), D('hyd', 'tb.hyd', 's')],
    m710: common(3, 4, false).concat(turb(1), seq(4, function (i) { return D('ct' + i, 'ct.' + i + '.on', 'm', 5, A('ct', i, OO)); }))
  };
  function vbv() { return pvb('vb', A('vb', null, OC)); }
  // 配管操作の弁(js/plants/pipe-valves.js)と同じ 1 つの弁
  function pvb(id, act) { return D(id, null, 'r', 0, act, null, { v: function (s) { if (s.xv && id in s.xv) { var q = s.xvT && s.xvT[id]; return [(q == null ? s.xv[id] : q) > 0.5, s.xv[id]]; } if (!s.pvPos && s.sim) s = s.sim; if (!s.pvPos || !s.pv || !s.pv[id]) return null; var x = s.pvPos(id), t = s.pvGo(id); return [(t == null ? x : t) > 0.5, x]; } }); }

  function state(own) { var s = ST.get(own); if (!s) { ST.set(own, s = {}); OWN.push(own); if (OWN.length > 6) OWN.shift(); } return s; }
  function reset(own) { if (own) { ST.set(own, {}); FR = new WeakMap(); } }
  // 保存した続きを読み込んだ時(ホスト): 前の運転の途中(回り上がり・止まりかけ)を捨て、保存した時の様子(pack の字)から始める。字が無い古い保存は、今の指令のとおりに落ち着いた状態から
  function restore(str) {
    var S = {}; if (typeof str === 'string') str.split(';').forEach(function (p) { var q = p.split(':'); S[q[0]] = q[1]; });
    FR = new WeakMap();
    OWN.forEach(function (own) {
      var list = own.__drvList || DEV[plant], s = S[own.__drvList ? 'm710' : plant], st = {}; ST.set(own, st);
      if (list && s && s.length === list.length) list.forEach(function (d, i) { var c = +s[i]; if (c > 0 && !/[rs]/.test(d.kind)) st[d.k] = { cmd: c === 3 || c === 4, s: [0, 0, 0.5, 1, 0.5, 0][c] }; });
    });
  }
  function mot(own, k) { return own._mb && own._mb.m[k]; }   // js/motor-bus.js の電動機
  function speed(own, d, m) {
    var e = mot(own, d.mb || d.k);
    return e ? e.s : m.s;
  }
  /* 途中の機器の割合(0〜1)。計算の式はこれを掛ける。表に無い物は、指令のまま(入 = 1・切 = 0・台数)。
     表の機器は途中でなくても入れておく: step の中で自動起動・保護停止した瞬間に、指令(1・0)がそのまま見えて値が 1 回だけ飛ぶのを防ぐ */
  var FR = new WeakMap();
  function frac(o, k, v) { var m = FR.get(o); if (v == null) { if (m) delete m[k]; return; } if (!m) FR.set(o, m = {}); m[k] = v; }
  function f(o, k) { var m = o && FR.get(o); if (m && m[k] !== undefined) return m[k]; var v = o ? o[k] : 0; return typeof v === 'number' ? v : v ? 1 : 0; }
  // 画面の数字(圧力・流量)のための割合 { 機器の名前: 0〜1 }。マルチの参加者の画面では、ホストから届いた途中の値(packF)を重ねる
  var RF = null;
  function fr(own) {
    var o = {}, list = own.__drvList || DEV[plant] || [];
    for (var i = 0; i < list.length; i++) { var d = list[i]; if (d.kind !== 'm' && d.kind !== 'v') continue; var r; try { r = d.r(own); } catch (e) { r = null; } if (r) o[d.k] = Math.round(f(r[0], r[1]) * 1e3) / 1e3; }
    var q = RM && RF && RF[own.__drvList ? 'm710' : plant]; if (q) for (var k in q) if (k in o) o[k] = q[k];
    return o;
  }
  // 途中の物(0 でも 1 でもない)だけを送る
  function packF() {
    var out = {};
    OWN.slice(-3).forEach(function (own) { var a = fr(own), b = null; for (var k in a) if (a[k] > 0 && a[k] < 1) (b = b || {})[k] = a[k]; out[own.__drvList ? 'm710' : plant] = b || {}; });
    return out;
  }
  function remoteF(x) {
    RF = null; if (!x || typeof x !== 'object') return; RF = {};
    [plant, 'm710'].forEach(function (p) { var a = x[p], b = {}; if (!Object.prototype.hasOwnProperty.call(x, p) || !a || typeof a !== 'object') return; for (var k in a) if (typeof a[k] === 'number' && a[k] >= 0 && a[k] <= 1) b[k] = a[k]; RF[p] = b; });
  }
  // step の前: 途中の機器だけ、計算に見せる値へ置き換える
  function begin(own, list) {
    var st = state(own), T = null;
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (d.kind === 'r') {   // 回転を自分で計算している機器は、始動・停止の音だけ
        if (!d.rot) continue; var g; try { g = d.v(own); } catch (e) { g = null; } if (!g) continue;
        var q = st[d.k]; if (!q) st[d.k] = { cmd: !!g[0] }; else if (q.cmd !== !!g[0]) { q.cmd = !!g[0]; say(d, q.cmd, own); }
        continue;
      }
      var r; try { r = d.r(own); } catch (e) { r = null; } if (!r) continue;
      var raw = r[0][r[1]], m = st[d.k];
      var cmd = !!raw; if (!m) { m = st[d.k] = { cmd: cmd, s: cmd ? 1 : 0 }; if (d.kind !== 's') frac(r[0], r[1], m.s); continue; }
      if (cmd !== m.cmd) { m.cmd = cmd; say(d, cmd, own); }
      if (d.kind === 's') continue;
      var s = speed(own, d, m), eff = s >= THR;
      // 低圧の小さい電動機の油圧・流量は、立ち上がりと定格への落ち着きをなだらかにする(前は一定の速さで上がり、定格で急に止まっていた。2026-12-30)
      var y = d.kind === 'm' && !mot(own, d.mb || d.k) ? s * s * (3 - 2 * s) : s;
      frac(r[0], r[1], cmd ? (s < 0.996 ? y : 1) : (s > 0.004 ? y : 0));
      if (eff !== cmd) (T = T || []).push(mask(r, eff, raw, d));
    }
    return T;
  }
  function mask(r, v, raw, d) {
    var x = { o: r[0], k: r[1], raw: raw, v: v, w: false };
    Object.defineProperty(x.o, x.k, { configurable: true, enumerable: true, get: function () { return v; }, set: function (n) { v = n; x.v = n; x.w = true; } });
    x.v0 = v; return x;
  }
  function end(own, list, T, dt) {
    if (T) T.forEach(function (x) {
      var v = !x.w || x.v === x.v0 ? x.raw : x.v;   // 号機が書いた値を優先する
      Object.defineProperty(x.o, x.k, { configurable: true, enumerable: true, writable: true, value: v });
    });
    if (!(dt > 0)) return;
    var st = state(own);
    for (var i = 0; i < list.length; i++) {
      var d = list[i], m = st[d.k]; if (!m || /[rs]/.test(d.kind)) continue;
      var q = dt / d.t;
      m.s = m.cmd ? Math.min(1, m.s + q) : Math.max(0, m.s - (d.kind === 'v' ? q : q * 0.6));
    }
  }
  // 今の動き [指令, 途中か]
  function look(own, d) {
    var st = state(own), m = st[d.k];
    if (d.kind === 'r') { var g; try { g = d.v(own); } catch (e) { g = null; } return g ? [!!g[0], g[0] ? g[1] < 0.95 : g[1] > 0.05] : null; }
    if (!m || d.kind === 's') return null;
    if (d.wait && !m.cmd && d.wait(own)) return [true, true, true];
    var s = speed(own, d, m);
    return [m.cmd, d.kind === 'v' ? (m.cmd ? s < 1 : s > 0) : (m.cmd ? s < 0.97 : s > 0.05)];
  }

  // ---- 号機の step に挟む ----
  function hook(proto, list) {
    if (!proto || proto.__drv || typeof proto.step !== 'function') return;
    Object.defineProperty(proto, '__drv', { value: true });
    var o = proto.step; proto.step = function () {
      var t0 = this.t || 0, T = begin(this, list), r;
      try { r = o.apply(this, arguments); } finally { end(this, list, T, (this.t || 0) - t0); }
      return r;
    };
    var r0 = proto.restore; if (typeof r0 === 'function') proto.restore = function () { var k = r0.apply(this, arguments); reset(this); return k; };
  }
  var plant = null, engines = [];
  function install() {
    [['PwrBOP', 'pwr'], ['BwrBOP', 'bwr'], ['SteamBOP', 'steam'], ['GtccBOP', 'gtcc'], ['HydroBOP', 'hydro']].forEach(function (p) {
      var a = global[p[0]]; if (a && a[p[0]]) { hook(a[p[0]].prototype, DEV[p[1]]); plant = p[1]; }
    });
    [['PowerPlantSimBN800', 'bn800'], ['PowerPlantSimCANDU6', 'candu6'], ['PowerPlantSimVVER1200', 'vver1200'], ['PowerPlantSimGTHTR', 'gthtr300']].forEach(function (p) {
      var a = global[p[0]]; if (a && a.Simulator) { hook(a.Simulator.prototype, DEV[p[1]]); plant = p[1]; }
    });
  }

  // ---- 画面(押ボタンの点滅)と音 ----
  var live = typeof document !== 'undefined';
  function say(d, on) {
    if (!live || !global.PPSSound || !global.PPSSound.dev) return;
    global.PPSSound.dev(d.kind === 'v' ? 'valve' : 'motor', on, d.k);
  }
  // 押ボタンの索引。機器ごとに画面全体を探すと、それだけで処理の半分を使っていたので、1 秒に 1 回まとめて作る(2026-12-26)
  var IDX = null, idxT = 0;
  function index() {
    var n = Date.now(); if (IDX && n - idxT < 1000 && n >= idxT) return IDX;
    var at = plant === 'rbmk' ? 'data-act' : 'data-bact', M = Object.create(null); IDX = M; idxT = n;
    [].forEach.call(document.querySelectorAll('[' + at + '],[data-vl]'), function (b) {
      var a = b.getAttribute(at), v = b.getAttribute('data-vl');
      if (a) (M[a] = M[a] || []).push(b); if (v && v !== a) (M[v] = M[v] || []).push(b);
    });
    return M;
  }
  function btn(d, i) {
    var L = d.act && index()[d.act[i]] || [], e = d.ids && document.getElementById(d.ids[i]);
    return e ? L.concat(e) : L;
  }
  function light(d, g) {
    for (var i = 0; i < 2; i++) { var on = g[1] && (i === 0) === g[0]; [].forEach.call(btn(d, i), function (b) { if (b.classList.contains('mv') !== on) b.classList.toggle('mv', on); var of = g[1] && !on; if (b.classList.contains('mvo') !== of) b.classList.toggle('mvo', of); }); }
  }
  function paint() {
    var done = {};
    function each(d, g) { var k = d.k + '|' + (d.act || d.ids); if (done[k]) return; g = g(); if (!g) return; done[k] = 1; light(d, g); }
    if (RM) { Object.keys(RM.s).reverse().forEach(function (key) { DEV[key].forEach(function (d, i) { each(d, function () { return far(d, RM.s[key][i]); }); }); }); return; }
    var L = OWN.slice(-3);
    for (var x = L.length - 1; x >= 0; x--) {
      var own = L[x], list = own.__drvList || DEV[plant]; if (!list) continue;
      list.forEach(function (d) { each(d, function () { return look(own, d); }); });
    }
  }

  // ---- マルチプレイ ----
  // 参加者の画面は計算を進めないので、動き始め(音)と途中(点滅)が分からない。ホストが機器ごとの様子を 1 字ずつ送り、参加者はそれを見て鳴らす・点滅させる
  // 字: 0 不明 / 1 停止 / 2 停止の途中 / 3 運転 / 4 起動の途中 / 5 起動の順番待ち
  var RM = null;   // 受け取った様子 { t: 模擬の時刻, s: { 表の名前: 字の並び } }。ホスト・一人の時は null
  function far(d, c) { return d.kind === 's' || !(c > 0) ? null : [c > 2, c % 2 === 0 || c > 4]; }
  function pack() {
    var o = {};
    OWN.slice(-3).forEach(function (own) {
      var list = own.__drvList || DEV[plant]; if (!list) return;
      o[own.__drvList ? 'm710' : plant] = list.map(function (d) {
        var g = look(own, d); if (g) return g[2] ? 5 : 1 + (g[0] ? 2 : 0) + (g[1] ? 1 : 0);
        var m = (ST.get(own) || {})[d.k]; return m ? (m.cmd ? 3 : 1) : 0;
      }).join('');
    });
    return Object.keys(o).map(function (k) { return k + ':' + o[k]; }).join(';');
  }
  function remote(str, t) {
    if (str == null) { RM = null; return; }
    if (typeof str !== 'string' || !/^([a-z0-9]+:[0-5]*(;|$))*$/.test(str)) return;
    var was = RM && !(t < RM.t) ? RM.s : {}, s = {};   // 時刻が戻った(初期条件・読込)時は、変わった物の音を鳴らさない
    str.split(';').forEach(function (p) {
      var q = p.split(':'), list = Object.prototype.hasOwnProperty.call(DEV, q[0]) && DEV[q[0]]; if (!list || q[1].length !== list.length) return;
      s[q[0]] = q[1];
      if (was[q[0]]) list.forEach(function (d, i) { var a = +was[q[0]][i], b = +q[1][i]; if (a > 4) a = 1; if (b > 4) b = 1; if (a && b && (a > 2) !== (b > 2) && (d.kind === 'm' || d.kind === 's' || d.rot)) say(d, b > 2); });
    });
    RM = { t: t, s: s };
  }

  // 音のため: 非常用ディーゼルが 1 台でも回っているか・押ボタンの電動機が何台回っているか
  function noise() {
    var r = { dg: false, n: 0 }, L = OWN.slice(-2);
    if (RM) { Object.keys(RM.s).forEach(function (key) { DEV[key].forEach(function (d, i) { if (+RM.s[key][i] > 2) { if (d.kind === 'm') r.n++; else if (/^edg/.test(d.k)) r.dg = true; } }); }); return r; }
    L.forEach(function (own) {
      var list = own.__drvList || DEV[plant]; if (!list) return;
      list.forEach(function (d) { if (d.kind === 'm' ? !!(ST.get(own) || {})[d.k] : /^edg/.test(d.k)) { var g = look(own, d); if (g && g[0]) { if (d.kind === 'm') r.n++; else r.dg = true; } } });
    });
    return r;
  }
  // 運転音のため: 回っている電動機と、その回転(0〜1)。参加者の画面では、ホストから届いた様子を使う
  function runs() {
    var o = {};
    function put(k, s) { if (s > 0.01) o[k] = s; }
    if (RM) { Object.keys(RM.s).forEach(function (key) { DEV[key].forEach(function (d, i) { if (d.kind === 'm' || d.rot) put(key + d.k, [0, 0, 0.4, 1, 0.6, 0][+RM.s[key][i]]); }); }); return o; }
    OWN.slice(-2).forEach(function (own) {
      var list = own.__drvList || DEV[plant], st = ST.get(own) || {}; if (!list) return;
      list.forEach(function (d) {
        if (d.kind === 'm') { if (st[d.k]) put((own.__drvList ? 'm710' : plant) + d.k, speed(own, d, st[d.k])); }
        else if (d.rot) { var g; try { g = d.v(own); } catch (e) { g = null; } if (g) put(plant + d.k, Math.min(1, g[1] || 0)); }
      });
    });
    return o;
  }
  global.PPDrive = { runs: runs, f: f, fr: fr, packF: packF, remoteF: remoteF, pack: pack, remote: remote, noise: noise, DEV: DEV, begin: begin, end: end, reset: reset, restore: restore, look: look, install: install, rbmk: function (p) { hook(p, DEV.rbmk); plant = 'rbmk'; },
    wrap: function (own) { try { Object.defineProperty(own, '__drvList', { value: DEV.m710, configurable: true }); } catch (e) {} } };
  install();
  if (live) setInterval(function () { if (!document.hidden) paint(); }, 120);
  if (typeof module !== 'undefined' && module.exports) module.exports = global.PPDrive;
})(typeof window !== 'undefined' ? window : globalThis);
