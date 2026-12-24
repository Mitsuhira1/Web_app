/* 7号機 GTHTR300 サブタブ (核計装・反応度 / 炉心・ヘリウム / 再生器・前置冷却器 / ガスタービン・発電機 / 停止系・保護 / 記録・保守) を 4〜6号機と同じ密度の盤にする。
 * 盤部品は 4〜6号機と同じ: 銘板・目盛付き帯指示計・照光押ボタン・7セグ窓・丸計器 (PPDial)・同期検定器・調節計 (PPSMA)・多軸目盛付き記録計。
 * 値はすべて engine-gthtr300.js から。軸振動・軸受温度だけはこのファイルの簡易モデル。 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = function () { return window.gthtrSim && window.gthtrSim(); };
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, t, dt, tau) { return v + (t - v) * (1 - Math.exp(-dt / tau)); }
  function fmt(v, d) { var n = isFinite(v) ? v : 0; if (Math.abs(n) < 0.5 * Math.pow(10, -(d || 0))) n = 0; return n.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  var icId = (new URLSearchParams(location.search).get('ic')) || 'rated';
  var cold = icId === 'cold';
  var RPM = 3600, MWT = 600, FLOW = 443.7;
  function initM(cold) { return { vib: cold ? 0.3 : 1.0, brgT: cold ? 25 : 60, phase: 0 }; }
  var M = initM(cold);
  function resetAux(sim) { cold = !!(sim && sim.ic && sim.ic.id === 'cold'); Object.assign(M, initM(cold)); }
  function step(dt) {
    var g = S().getState();
    M.vib = relax(M.vib, 0.3 + g.rpm / RPM * 0.9 + (Math.abs(g.rpm - 2200) < 150 ? 1.4 : 0), dt, 5);
    M.brgT = relax(M.brgT, 25 + g.rpm / RPM * 35, dt, 60);
    M.phase = (M.phase + (g.brk ? 0 : (g.rpm / RPM * 60 - 60) * 360 * dt)) % 360;
  }

  /* ---------------- 盤の部品 (4〜6号機と同じ) ---------------- */
  function strip(tno, name, k, lo, hi, unit, rz) {
    return '<div class="strip"><span class="nm"><span class="tno">' + tno + '</span>' + name + '</span><div class="bar" data-range="' + lo + ',' + hi + '">' + (rz || '') +
      '<div class="mk" data-bm="' + k + '" data-lo="' + lo + '" data-hi="' + hi + '"></div></div><span class="dig val"><span data-bv="' + k + '">0</span><span class="unit">' + unit + '</span></span></div>';
  }
  function rzL(p) { return '<div class="rz lft" style="left:0;width:' + p + '%"></div>'; }
  function rzH(p) { return '<div class="rz" style="left:' + p + '%;right:0"></div>'; }
  function cell(lab, a1, t1, o1, a2, t2, o2, dig, unit, lens) {
    return '<div><span class="lab">' + lab + '</span><button data-bact="' + a1 + '"' + (lens ? ' data-lens="gn"' : '') + ' data-bo="' + o1 + '">' + t1 + '</button>' +
      '<button data-bact="' + a2 + '"' + (lens ? ' data-lens="rd"' : '') + ' data-bo="' + o2 + '">' + t2 + '</button>' +
      (dig ? '<span class="dig"><span data-bv="' + dig + '">0</span><span class="unit">' + unit + '</span></span>' : '') + '</div>';
  }
  function ttl(t, tag, extra) { return '<div class="pttl"><span class="mp">' + t + '</span><span class="tagplate">' + tag + '</span>' + (extra || '') + '</div>'; }
  function rec(id, tag, pens, below) {
    return '<div class="panel grow">' + ttl('記録計', tag) + '<div class="tleg">' + pens.map(function (p) { return '<span class="lab"><i style="background:' + p[1] + '"></i>' + p[0] + '</span>'; }).join('') +
      '</div><div class="tbox"><canvas id="' + id + '"></canvas></div>' + (below || '') + '</div>';
  }
  function ann(tag, it) {
    return '<div class="panel grow">' + ttl('警報窓', tag) + '<div class="anng">' + it.map(function (a) { return '<span data-bo="' + a[1] + '"' + (/АЗ 作動|スクラム|SDS. 作動|トリップ|RSS 作動|^ПЗ|УПЗ/.test(a[0]) ? ' class="rd"' : '') + '>' + a[0].replace(/ (?![A-Za-z0-9(])|(?<![A-Za-z0-9)]) /g, '') + '</span>'; }).join('') + '</div></div>';
  }
  function ind(t, bo, lens) { return '<span class="ind sq" data-lens="' + (lens || 'am') + '" data-bo="' + bo + '">' + t + '</span>'; }
  function kv(lab, k, unit) { return '<span class="lab">' + lab + '</span><span class="dig"><span data-bv="' + k + '">0</span>' + (unit ? '<span class="unit">' + unit + '</span>' : '') + '</span>'; }
  function nrun(k) { return '<span style="margin-left:auto" class="lab"><span class="num" data-bv="' + k + '">0</span> 台 運転</span>'; }
  var i;

  /* ---- 核計装・反応度 ---- */
  var nis = '<div class="c8v"><div class="vgrid g3c">';
  nis += '<div class="col"><div class="panel fix">' + ttl('起動領域 (中性子源領域)', '13-31') + strip('13-32', 'SRM-1 計数率', 'su1', 0, 6, 'lg cps', rzH(83)) + strip('13-33', 'SRM-2 計数率', 'su2', 0, 6, 'lg cps', rzH(83)) +
    '<div class="fz">' + kv('計数', 'suC', 'cps') + kv('起動率', 'sur', 'dpm') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('出力領域 (電離箱)', '13-34') + strip('13-35', 'PRM-A 出力', 'pa', 0, 120, '%', rzH(88)) + strip('13-36', 'PRM-B 出力', 'pb', 0, 120, '%', rzH(88)) + strip('13-37', 'PRM-C 出力', 'pc', 0, 120, '%', rzH(88)) +
    '<div class="fz">' + kv('対数率', 'lr', '%/s') + kv('周期', 'per', 's') + '</div></div>';
  nis += '<div class="panel fix">' + ttl('熱出力・崩壊熱', '13-41') + strip('13-42', '熱出力', 'th', 0, 700, 'MW', rzH(87)) + strip('13-43', '崩壊熱', 'dH', 0, 45, 'MW') + '</div>' +
    ann('13-82', [['中性子出力 高', 'anN1'], ['周期 短', 'anN2'], ['対数率 高', 'anN3'], ['計数率 高', 'anN4'], ['制御棒 手動', 'anN5'], ['引抜阻止', 'anN6'], ['RSS 作動', 'anN7'], ['スクラム', 'anN8']]) + '</div>';
  nis += '<div class="col"><div class="panel fix">' + ttl('反応度 内訳', '13-51') + strip('13-52', '制御棒', 'rRod', -15000, 0, 'pcm') + strip('13-53', 'Xe', 'rXe', -3000, 0, 'pcm') +
    strip('13-54', '燃料 ドップラー', 'rFu', -3000, 500, 'pcm') + strip('13-55', '黒鉛 (減速材)', 'rMo', -3000, 500, 'pcm') + strip('13-56', '合計', 'rTot', -300, 300, 'pcm') + '</div>';
  nis += '<div class="panel fix">' + ttl('キセノン・ヨウ素', '13-61') + strip('13-62', 'Xe 相対', 'xe', 0, 2.5, '比') + strip('13-63', 'I 相対', 'iR', 0, 2.5, '比') + '</div>';
  nis += '<div class="panel fix">' + ttl('制御棒 30 対・後備停止系 (挿入)', '13-71') + strip('13-72', '炉心側', 'ri', 0, 100, '%') + strip('13-73', '反射体側', 'ro', 0, 100, '%') +
    strip('13-74', '後備停止系 RSS', 'rss', 0, 100, '%') + '<div class="pps-cells">' + cell('炉心側', 'ri-in', '挿入', 'riI', 'ri-out', '引抜', 'riO') + cell('反射体側', 'ro-in', '挿入', 'roI', 'ro-out', '引抜', 'roO') +
    cell('停止', 'r-stop', '炉心側', 'rsI', 'ro-stop', '反射体', 'rsO') + '</div></div>';
  nis += '<div class="panel grow">' + ttl('炉出口温度 制御', '13-15') + strip('13-14', '炉出口 温度', 'tOut', 400, 950, '℃', rzH(85)) +
    '<div class="spd-wrap" style="align-items:center;justify-content:flex-start;gap:14px;margin-top:4px"><div class="spd-left" style="flex:none"><div class="pps-cells">' + cell('制御棒', 'r-man', '手動', 'rM', 'r-auto', '自動', 'rA') +
    '<div><span class="lab">引抜阻止</span><span class="grow">' + ind('阻止', 'blk', 'am') + '</span></div></div></div><div class="ma-bank"><div class="ma" data-ma="g10to"></div></div></div></div></div>';
  nis += '<div class="col">' + PPSHold.panel() + rec('c8trN', '13-81', [['中性子出力 (lg)', '#b8321f'], ['中性子出力', '#27407e'], ['Xe', '#2d7a36'], ['炉心側 挿入', '#8a5a14']], PPPrLamps.html(['PRM-A', 'PRM-B', 'PRM-C'])) + '</div>';
  nis += '</div></div>';

  /* ---- 炉心・ヘリウム ---- */
  var pri = '<div class="c8v"><div class="vgrid g3p">';
  pri += '<div class="col"><div class="panel fix">' + ttl('炉心温度', '21-40') + strip('21-02', '燃料 (最高)', 'tF', 0, 1500, '℃', rzH(83)) + strip('21-03', '黒鉛 (平均)', 'tG', 0, 1100, '℃', rzH(91)) +
    strip('21-04', '炉入口 He', 'tIn', 0, 700, '℃') + strip('21-05', '炉出口 He', 'tOut', 0, 950, '℃', rzH(92)) + strip('21-06', '炉内 温度上昇', 'dT', 0, 400, '℃') +
    '<div class="fz">' + kv('出口設定', 'toSet', '℃') + kv('中性子出力', 'nP', '%') + '</div></div>' + rec('c8trP', '21-21', [['炉出口', '#b8321f'], ['炉入口', '#27407e'], ['燃料', '#2d7a36'], ['黒鉛', '#8a5a14']]) + '</div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('ヘリウム 1 次系', '22-40') + strip('22-07', 'He 圧力', 'p', 0, 8, 'MPa', rzH(91)) + strip('22-03', 'He 流量', 'flow', 0, 500, 'kg/s') +
    strip('22-04', '在庫量', 'inv', 0, 110, '%') + strip('22-05', '在庫量 目標', 'invT', 0, 110, '%') + strip('22-06', 'He 貯蔵タンク', 'tank', 0, 100, '%', rzL(10)) +
    '<div class="spd-wrap" style="align-items:center;justify-content:flex-start;gap:14px;margin-top:4px"><div class="spd-left" style="flex:none"><div class="pps-cells">' + cell('在庫量 制御', 'iv-man', '手動', 'ivM', 'iv-auto', '自動', 'ivA') + '</div></div><div class="ma-bank"><div class="ma" data-ma="g10iv"></div></div></div></div>' +
    ann('22-41', [['He 圧力 高', 'anZ1'], ['He 圧力 低', 'anZ2'], ['He 流量 低', 'anZ3'], ['インベントリ 手動', 'anZ4'], ['貯蔵タンク 低', 'anZ5'], ['貯蔵タンク 高', 'anZ6'], ['在庫量 偏差 大', 'anZ7'], ['炉出口 温度 高', 'anZ8']]) +
    rec('c8trZ', '22-42', [['He 圧力', '#b8321f'], ['He 流量', '#27407e'], ['在庫量', '#2d7a36'], ['He 貯蔵タンク', '#8a5a14']]) + '</div>';
  pri += '<div class="col"><div class="panel fix">' + ttl('停止時冷却系 SCS', '34-11') + strip('34-12', '崩壊熱', 'dH', 0, 45, 'MW') + strip('34-13', '黒鉛 (平均)', 'tG', 0, 1100, '℃') +
    '<div class="pps-cells">' + cell('SCS', 'scs-on', '起動', 'scsOn', 'scs-off', '停止', 'scsOff', null, null, 1) + '</div></div>';
  pri += '<div class="panel fix">' + ttl('炉容器冷却系 VCS (受動)', '34-21') + strip('34-22', 'VCS 除熱', 'vcs', 0, 6, 'MW') +
    '<div class="pps-cells"><div><span class="lab">VCS</span><span class="grow">' + ind('常時 運転', 'vcsOn', 'gn') + '</span></div></div></div>' +
    ann('34-31', [['SCS 運転', 'anQ1'], ['VCS 運転', 'anQ2'], ['黒鉛 温度 高', 'anQ3'], ['燃料 温度 高', 'anQ4'], ['崩壊熱 除去 中', 'anQ5'], ['炉心 ΔT 大', 'anQ6'], ['炉入口 温度 高', 'anQ7'], ['炉出口 温度 低', 'anQ8']]) +
    rec('c8trQ', '34-41', [['崩壊熱', '#b8321f'], ['VCS 除熱', '#27407e'], ['黒鉛', '#2d7a36']]) + '</div>';
  pri += '</div></div>';

  /* ---- 再生器・前置冷却器 ---- */
  var sg = '<div class="c8v"><div class="vgrid g3p">';
  sg += '<div class="col"><div class="panel fix">' + ttl('再生熱交換器 (温度効率 95%)', '23-01') + strip('23-02', '高温側 入口', 'tTo', 0, 700, '℃', rzH(91)) + strip('23-03', '高温側 出口', 'tRo', 0, 700, '℃') +
    strip('23-04', '低温側 入口', 'tCo', 0, 700, '℃') + strip('23-05', '低温側 出口', 'tRh', 0, 700, '℃') + '<div class="fz">' + kv('交換熱量', 'qRec', 'MW') + kv('温度効率', 'eRec', '%') + '</div></div>' +
    rec('c8trS', '23-21', [['高温側 入口', '#b8321f'], ['高温側 出口', '#27407e'], ['低温側 入口', '#2d7a36'], ['低温側 出口', '#8a5a14']]) + '</div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('前置冷却器 (乾式空冷)', '24-01') + strip('24-02', '除熱', 'qPc', 0, 400, 'MW') + strip('24-03', '入口 He', 'tRo', 0, 300, '℃') +
    strip('24-04', '圧縮機 入口', 'tCi', 0, 60, '℃', rzH(67)) + '<div class="pps-cells winb c4">';
  for (i = 1; i <= 4; i++) sg += cell('送風機 ' + i, 'fan-start-' + i, '起動', 'fn' + i + 'On', 'fan-stop-' + i, '停止', 'fn' + i + 'Off', null, null, 1);
  sg += '</div><div class="fz">' + kv('運転台数', 'fanN', '台') + kv('外気', 'amb', '℃') + '</div></div>' + ann('25-21', [['ファン 停止 あり', 'anF1'], ['ファン 全停', 'anF2'], ['圧縮機 入口 温度 高', 'anF3'], ['前置冷却 除熱 低', 'anF4'], ['送風機 1 停止', 'anF5'], ['送風機 2 停止', 'anF6'], ['送風機 3 停止', 'anF7'], ['送風機 4 停止', 'anF8'], ['圧縮機 入口 温度 低', 'anF9'], ['前置冷却器 入口 温度 高', 'anFA'], ['除熱 過大', 'anFB'], ['外気 温度 高', 'anFC']]) +
    rec('c8trF', '24-21', [['除熱', '#b8321f'], ['圧縮機 入口', '#27407e'], ['送風機', '#2d7a36']]) + '</div>';
  sg += '<div class="col"><div class="panel fix">' + ttl('バイパス弁 (圧縮機出口 → 前置冷却器)', '22-21') + strip('22-24', '開度', 'by', 0, 100, '%', rzH(5)) + strip('22-23', '回転数', 'rpm', 0, 4000, 'rpm', rzH(95)) +
    '<div class="spd-wrap" style="align-items:center;justify-content:flex-start;gap:14px;margin-top:4px"><div class="spd-left" style="flex:none"><div class="pps-cells">' + cell('制御', 'by-man', '手動', 'byM', 'by-auto', '自動', 'byA') + '</div></div><div class="ma-bank"><div class="ma" data-ma="g10by"></div></div></div></div>' +
    ann('22-31', [['バイパス弁 開', 'anB1'], ['バイパス 手動', 'anB2'], ['再生器 入口 温度 高', 'anB3'], ['タービン 出口 温度 高', 'anB4'], ['バイパス弁 全開', 'anB5'], ['再生器 温度効率 低', 'anB6'], ['再生器 出口 温度 高', 'anB7'], ['炉入口 温度 低', 'anB8'], ['過速度 防止 動作', 'anB9']]) +
    rec('c8trB', '22-51', [['バイパス弁', '#b8321f'], ['回転数', '#27407e'], ['高温側 入口', '#2d7a36']]) + '</div>';
  sg += '</div></div>';

  /* ---- ガスタービン・発電機 ---- */
  var tb = '<div class="c8v"><div class="vgrid g3c">';
  tb += '<div class="col"><div class="panel fix">' + ttl('ガスタービン (6 段)', '51-10') + strip('51-12', '入口 (炉出口)', 'tOut', 0, 950, '℃', rzH(92)) + strip('51-13', '出口', 'tTo', 0, 700, '℃') +
    strip('51-14', 'タービン 仕事', 'wT', 0, 700, 'MW') + '</div>';
  tb += '<div class="panel fix">' + ttl('圧縮機 (20 段)', '51-20') + strip('51-25', '入口', 'tCi', 0, 60, '℃', rzH(67)) + strip('51-23', '出口', 'tCo', 0, 300, '℃') +
    strip('51-24', '圧縮機 仕事', 'wC', 0, 500, 'MW') + '<div class="fz">' + kv('正味', 'netW', 'MW') + kv('サイクル効率', 'eta', '%') + '</div></div>';
  tb += '<div class="panel fix">' + ttl('軸振動・軸受', '52-21') + strip('52-22', '軸振動', 'vib', 0, 10, 'mm/s', rzH(70)) + strip('52-23', '軸受温度', 'brgT', 0, 120, '℃', rzH(75)) + '</div>' + ann('52-31', [['軸振動 高', 'anC1'], ['軸受 温度 高', 'anC2'], ['過速度', 'anC3'], ['危険速度 域', 'anC4'], ['軸振動 高高', 'anC5'], ['軸受 温度 高高', 'anC6'], ['低速', 'anC7'], ['圧縮機 出口 温度 高', 'anC8'], ['圧縮機 仕事 過大', 'anC9'], ['タービン 入口 温度 高', 'anCA'], ['タービン 仕事 低', 'anCB'], ['サージ 余裕 低', 'anCC']]) +
    rec('c8trC', '51-31', [['炉出口', '#b8321f'], ['高温側 入口', '#27407e'], ['低温側 入口', '#2d7a36'], ['圧縮機 入口', '#8a5a14']]) + '</div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('起動・負荷制御 (3600 rpm)', '53-01') + '<div class="fz">' + kv('回転数', 'rpm', 'rpm') + kv('負荷 指令', 'ldRef', 'MW') + '</div>' +
    '<div class="spd-wrap"><div class="spd-left"><div class="pps-cells">' + cell('起動装置 SFC', 'sfc-off', '切', 'sfcOff', 'sfc-on', '入', 'sfcOn') +
    '<div><span class="lab">ガスタービン</span><span class="brow b2"><button data-bact="tg-trip" data-lens="rd" data-bo="tgTr">トリップ</button><button data-bact="tg-reset">GT 復帰</button></span></div>' +
    '</div></div><div class="ma-bank"><div class="ma" data-ma="g10ld"></div><div class="ma" data-ma="g10lr"></div></div></div></div>';
  tb += '<div class="panel grow">' + ttl('発電機', '54-01') + '<div class="gdials"><div><svg viewBox="0 0 100 100" id="c8dHz"></svg><span class="lab">周波数</span></div>' +
    '<div><svg viewBox="0 0 100 100" id="c8dKv"></svg><span class="lab">電圧</span></div><div><svg viewBox="0 0 100 100" id="c8dMW"></svg><span class="lab">電力</span></div></div>' +
    '<div class="genlow"><div class="syncwrap"><svg viewBox="0 0 100 100" id="c8sync"></svg><div class="lab" style="text-align:center">同期検定器</div></div><div class="gsw"><div class="kvc">' +
    '<div class="kv"><span class="lab">系統</span><span class="dig w104"><span data-bv="grid">60.00</span><span class="unit">Hz</span></span></div>' +
    '<div class="kv"><span class="lab">電気出力</span><span class="dig w104"><span data-bv="mw">0</span><span class="unit">MW</span></span></div></div>' +
    '<div class="gsw-row"><div class="pps-cells"><div><span class="lab">遮断器</span><span class="brow b2"><button data-bact="brk-open" data-bo="brkOff">開放</button><button data-bact="brk-close" data-bo="brkOn">投入</button></span></div></div></div></div></div></div>' +
    ann('54-21', [['遮断器 開', 'anG1'], ['GT トリップ', 'anG2'], ['SFC 運転', 'anG3'], ['逆電力', 'anG4'], ['出力 過大', 'anG5'], ['同期外れ', 'anG6']]) + '</div>';
  tb += '<div class="col"><div class="panel fix">' + ttl('サイクル 状態', '55-01') + strip('55-02', 'He 圧力', 'p', 0, 8, 'MPa', rzH(91)) + strip('55-03', 'He 流量', 'flow', 0, 500, 'kg/s') +
    strip('55-04', 'バイパス弁', 'by', 0, 100, '%') + strip('55-05', '在庫量', 'inv', 0, 110, '%') + '</div>' +
    rec('c8trT', '55-21', [['回転数', '#b8321f'], ['軸振動', '#27407e'], ['正味出力', '#2d7a36'], ['電気出力', '#8a5a14']]) + '</div>';
  tb += '</div></div>';

  /* ---- 停止系・保護 ---- */
  var SD1 = [['中性子出力 高', '110 %', 'a0'], ['周期 短 (出力 10% 未満)', '10 s', 'a1'], ['炉出口温度 高', '900 ℃', 'a2'], ['燃料温度 高', '1,400 ℃', 'a3'],
    ['He 圧力 高', '7.6 MPa', 'a4'], ['He 圧力 低', '在庫量比 65 %', 'a5'], ['He 流量 低', '在庫量比 30 %', 'a6'], ['GT トリップ (出力 30% 超)', '—', 'a7']];
  function aztbl(rows) {
    var h = '<div class="azt"><span class="lh">信号</span><span class="lh">設定値</span><span class="lh">現在値</span><span></span>';
    rows.forEach(function (r) { h += '<span class="lab">' + r[0] + '</span><span class="lab sv">' + r[1] + '</span><span class="dig"><span data-bv="' + r[2] + '">0</span></span>' + ind('', r[2] + 'L', 'rd'); });
    return h + '</div>';
  }
  var saf = '<div class="c8v"><div class="vgrid g3c">';
  saf += '<div class="col"><div class="panel fix">' + ttl('原子炉 スクラム 信号', '63-11') + aztbl(SD1) +
    '<div class="pps-cells"><div><span class="lab">スクラム</span><span class="grow">' + ind('作動', 'scOn', 'rd') + ind('待機', 'scRdy', 'gn') + '</span></div>' +
    '<div><span class="lab">スクラム 復帰</span><span class="brow b2"><button data-bact="sc-rst">復帰</button></span></div></div>' +
    '<div class="fz">' + kv('原因', 'why', '') + '</div></div>';
  saf += '<div class="panel fix">' + ttl('制御棒 30 対 (挿入)', '63-31') + strip('63-32', '炉心側', 'ri', 0, 100, '%') + strip('63-33', '反射体側', 'ro', 0, 100, '%') + '</div>' +
    ann('63-12', [['スクラム', 'anA1'], ['RSS 作動', 'anA2'], ['中性子出力 高', 'anA3'], ['周期 短', 'anA4'], ['He 圧力 高', 'anA5'], ['He 圧力 低', 'anA6'], ['He 流量 低', 'anA7'], ['GT トリップ', 'anA8']]) + '</div>';
  saf += '<div class="col"><div class="panel fix">' + ttl('後備停止系 RSS (B4C ペレット)', '63-21') + strip('63-22', 'RSS 落下', 'rss', 0, 100, '%') +
    '<div class="pps-cells"><div><span class="lab">RSS</span><span class="grow">' + ind('作動', 'rssOn', 'rd') + ind('待機', 'rssRdy', 'gn') + '</span></div>' +
    '<div><span class="lab">RSS 手動</span><span class="brow b2"><button data-bact="rss">作動</button></span></div>' +
    '<div><span class="lab">RSS 復旧</span><span class="brow b2"><button data-bact="rss-rst" data-bo="rssLf">復旧</button></span></div></div></div>';
  saf += '<div class="panel fix">' + ttl('崩壊熱 除去', '63-41') + strip('63-42', '崩壊熱', 'dH', 0, 45, 'MW') + strip('63-43', 'VCS 除熱', 'vcs', 0, 6, 'MW') +
    '<div class="pps-cells">' + cell('SCS', 'scs-on', '起動', 'scsOn', 'scs-off', '停止', 'scsOff', null, null, 1) +
    '<div><span class="lab">VCS</span><span class="grow">' + ind('常時 運転', 'vcsOn', 'gn') + '</span></div></div></div>';
  saf += '<div class="panel fix">' + ttl('1 次系 状態', '62-31') + strip('62-32', '中性子出力', 'nP', 0, 120, '%', rzH(91)) + strip('62-33', '炉出口 温度', 'tOut', 0, 950, '℃', rzH(94)) +
    strip('62-34', '燃料 温度', 'tF', 0, 1500, '℃', rzH(93)) + strip('62-35', 'He 圧力', 'p', 0, 8, 'MPa', rzH(95)) + strip('62-36', 'He 流量', 'flow', 0, 500, 'kg/s') + '</div>' +
    rec('c8trA', '62-41', [['中性子出力', '#b8321f'], ['炉出口', '#27407e'], ['He 圧力', '#2d7a36'], ['He 流量', '#8a5a14']]) + '</div>';
  saf += '<div class="col">' + rec('c8trY', '63-51', [['中性子出力', '#b8321f'], ['燃料', '#27407e'], ['RSS', '#2d7a36'], ['制御棒 炉心側', '#8a5a14']]) + '</div>';
  saf += '</div></div>';

  /* ---- 記録・保守 ---- */
  var PENS = [['中性子出力', '%', 0, 120, '#b8321f', 'nP'], ['炉出口', '℃', 0, 950, '#27407e', 'tOut'], ['炉入口', '℃', 0, 700, '#4f7fc4', 'tIn'], ['燃料', '℃', 0, 1500, '#2d7a36', 'tF'],
    ['He 圧力', 'MPa', 0, 8, '#8a5a14', 'p'], ['He 流量', 'kg/s', 0, 500, '#6a3d8f', 'flow'], ['在庫量', '%', 0, 110, '#1f7a75', 'inv'], ['バイパス弁', '%', 0, 100, '#a0662a', 'by'],
    ['電気出力', 'MW', 0, 300, '#c0398a', 'mw'], ['回転数', 'rpm', 0, 4000, '#555a5e', 'rpm'], ['圧縮機 入口', '℃', 0, 60, '#3b6e2a', 'tCi'], ['Xe', '比', 0, 2.5, '#9a7d16', 'xe']];
  var penOn; try { penOn = JSON.parse(localStorage.getItem('pps-g10-pens')); } catch (e) { penOn = null; }
  if (!Array.isArray(penOn) || penOn.length !== PENS.length) penOn = PENS.map(function (p, j) { return [0, 1, 4, 8].indexOf(j) >= 0; });
  var recH = '<div class="c8v"><div class="vgrid g2r">';
  recH += '<div class="col"><div class="panel grow">' + ttl('記録計', '42-21') + '<div class="pensel">' +
    PENS.map(function (p, j) { return '<label class="lab"><input type="checkbox" data-pen="' + j + '"' + (penOn[j] ? ' checked' : '') + '><i style="background:' + p[4] + '"></i>' + p[0] + '</label>'; }).join('') +
    '</div><div class="tbox"><canvas id="c8trR"></canvas></div></div></div>';
  recH += '<div class="col"><div class="panel evp">' + ttl('事象記録', '14-11') + '<div class="evlog" id="c8ev"></div></div>' +
    '<div class="panel fix">' + ttl('保存・読込', '14-21') + '<div class="pps-cells">';
  for (i = 1; i <= 3; i++) recH += '<div><span class="lab">枠 ' + i + '</span><span class="brow b2"><button data-bact="slot-save-' + i + '">保存</button><button data-bact="slot-load-' + i + '">読込</button></span><span class="lab slotinfo" data-slot="' + i + '">空</span></div>';
  recH += '</div></div></div></div></div>';

  $('nisTab').innerHTML = nis; $('priTab').innerHTML = pri; $('sgTab').innerHTML = sg; $('tbTab').innerHTML = tb; $('safTab').innerHTML = saf; $('recTab').innerHTML = recH;
  ['priTab', 'sgTab', 'tbTab', 'nisTab', 'safTab', 'recTab'].forEach(function (id) { $(id).style.padding = '0'; });
  if (window.PPSMA && PPSMA.scan) PPSMA.scan(document);
  if (window.PPDial) {
    PPDial.fill('c8dHz', { min: 55, max: 65, major: 2, minor: 4, unit: 'Hz', digits: 0 });
    PPDial.fill('c8dKv', { min: 0, max: 30, major: 5, minor: 5, unit: 'kV', digits: 0 });
    PPDial.fill('c8dMW', { min: 0, max: 300, major: 50, minor: 5, unit: 'MW', digits: 0 });
    PPDial.syncFill('c8sync', 'c8syncN');
  }

  /* ---------------- 操作 ---------------- */
  var msg = '';
  function act(a) {
    var sim = S(), m;
    if (a === 'hold-rel') { sim.holdRelease(); return true; }
    if (a === 'ri-in') { sim.rodMove(0, 1); return true; } if (a === 'ri-out') { sim.rodMove(0, -1); return true; } if (a === 'r-stop') { sim.rodMove(0, 0); return true; }
    if (a === 'ro-in') { sim.rodMove(1, 1); return true; } if (a === 'ro-out') { sim.rodMove(1, -1); return true; } if (a === 'ro-stop') { sim.rodMove(1, 0); return true; }
    if (a === 'r-auto') { sim.setRodAuto(true); return true; } if (a === 'r-man') { sim.setRodAuto(false); return true; }
    if (a === 'iv-auto') { sim.setInvAuto(true); return true; } if (a === 'iv-man') { sim.setInv(sim.invTarget); return true; }
    if (a === 'by-auto') { sim.setBypassAuto(true); return true; } if (a === 'by-man') { sim.setBypass(sim.bypass); return true; }
    if ((m = /^fan-(start|stop)-(\d)$/.exec(a))) { sim.setFan(+m[2] - 1, m[1] === 'start'); return true; }
    if (a === 'scs-on') { sim.setScs(true); return true; } if (a === 'scs-off') { sim.setScs(false); return true; }
    if (a === 'sfc-on') { sim.setSfc(true); return true; } if (a === 'sfc-off') { sim.setSfc(false); return true; }
    if (a === 'tg-trip') { sim.tgTrip('手動'); return true; } if (a === 'tg-reset') { sim.tgReset(); return true; }
    if (a === 'brk-open') { sim.breaker(false); return true; } if (a === 'brk-close') { sim.breaker(true); return true; }
    if (a === 'sc-rst') { sim.resetScram(); return true; } if (a === 'rss') { sim.rssTrip(); return true; } if (a === 'rss-rst') { sim.rssReset(); return true; }
    if ((m = /^slot-(save|load)-(\d)$/.exec(a))) { slot(m[1], +m[2]); return true; }
    return null;
  }
  var SLOTKEY = 'pps_gthtr300_slot_';
  function slot(op, n) {
    var s = S();
    if (op === 'save') {
      var o = {}; Object.keys(s).forEach(function (k) { var v = s[k]; if (typeof v !== 'function' && k !== 'ic' && k !== 'def' && k !== '__ma') o[k] = v; });
      var g = s.getState(); localStorage.setItem(SLOTKEY + n, JSON.stringify({ label: new Date().toLocaleString('ja-JP') + ' 出力 ' + (g.powerFrac * 100).toFixed(1) + '%', st: o, aux: { M: M } }));
    } else {
      var d = null; try { d = JSON.parse(localStorage.getItem(SLOTKEY + n) || 'null'); } catch (e) { d = null; }
      if (!d || !d.st) return; Object.keys(d.st).forEach(function (k) { s[k] = d.st[k]; });
      if (d.aux) { Object.assign(M, d.aux.M); }   // 補機 (この盤の状態)。前の版の保存には入っていない
      hist.length = 0;
    }
    slotInfo();
  }
  function slotInfo() {
    [].forEach.call(document.querySelectorAll('.c8v .slotinfo'), function (el) {
      var d = null; try { d = JSON.parse(localStorage.getItem(SLOTKEY + el.dataset.slot) || 'null'); } catch (e) { d = null; }
      el.textContent = d ? d.label : '空';
    });
  }
  slotInfo();
  document.addEventListener('change', function (e) {
    var c = e.target; if (!c.dataset || c.dataset.pen == null || !c.closest('.c8v')) return;
    penOn[+c.dataset.pen] = c.checked; try { localStorage.setItem('pps-g10-pens', JSON.stringify(penOn)); } catch (x) {}
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.c8v [data-bact]'); if (!b) return;
    var r = act(b.dataset.bact); if (typeof r === 'string') msg = r;
    render();
  });

  /* ---------------- 記録計 (4号機と同じ多軸目盛) ---------------- */
  var SPAN = 600, hist = [];
  function tlab(v, d) { var a = Math.abs(v); var t = a >= 1000 ? Math.round(a).toLocaleString('en-US') : a.toFixed(d || 0); return (v < 0 ? '−' : '') + t; }
  function drawTrend(cv, series) {
    if (!cv) return; var cw = cv.clientWidth, ch = cv.clientHeight; if (cw <= 0 || ch <= 0) return;
    var k = 2, W = cw * k, H = ch * k; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var c = cv.getContext('2d'); c.clearRect(0, 0, W, H);
    var FONT = "'Power Panel Meiban','Power Panel Maru',sans-serif", fs = 10 * k; c.font = fs + 'px ' + FONT;
    var fr = ch >= 145 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
    series.forEach(function (q) { var w = c.measureText(q.unit).width; fr.forEach(function (f) { w = Math.max(w, c.measureText(tlab(q.lo + (q.hi - q.lo) * f, q.dec)).width); }); q.w = w + 6 * k; });
    var top = 14 * k, bot = 14 * k, x0 = 4 * k, x1 = W - 9 * k; series.forEach(function (q) { x0 += q.w; });
    var y0 = top, y1 = H - bot;
    c.fillStyle = '#f1ecd9'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (var i = 0; i <= 10; i++) { var y = Math.round(y1 - (y1 - y0) * i / 10) + 0.5; c.strokeStyle = i % 5 ? '#d3c8aa' : '#a8997a'; c.lineWidth = i % 5 ? 0.8 : 1.5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); }
    c.textAlign = 'center'; c.fillStyle = '#2a2b27';
    for (var m = 0; m <= SPAN / 60; m++) { var x = Math.round(x1 - (x1 - x0) * m * 60 / SPAN) + 0.5, mj = m % 5 === 0; c.strokeStyle = mj ? '#a8997a' : '#dcd2b6'; c.lineWidth = mj ? 1.5 : 0.8; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); if (mj) c.fillText(m ? '−' + m : '0', x, H - 3 * k); }
    c.textAlign = 'left'; c.fillText('分', 4 * k, H - 3 * k); c.strokeStyle = '#5d574a'; c.lineWidth = k; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    var xs = 4 * k;
    series.forEach(function (q) {
      var xr = xs + q.w - 3 * k; c.fillStyle = q.color; c.textAlign = 'right';
      c.font = 'bold ' + fs + 'px ' + FONT; c.fillText(q.unit, xr, top - 4 * k); c.font = fs + 'px ' + FONT;
      fr.forEach(function (f) { var yy = y1 - (y1 - y0) * f; c.textBaseline = f === 1 ? 'top' : (f === 0 ? 'alphabetic' : 'middle'); c.fillText(tlab(q.lo + (q.hi - q.lo) * f, q.dec), xr, f === 1 ? yy + k : (f === 0 ? yy - k : yy)); });
      c.textBaseline = 'alphabetic'; c.fillRect(xs, top - 2 * k, q.w - 4 * k, 1.4 * k); xs += q.w;
    });
    if (!hist.length) return;
    var t1 = hist[hist.length - 1].t, t0 = t1 - SPAN;
    c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
    series.forEach(function (q) {
      c.strokeStyle = q.color; c.lineWidth = 1.4 * k; c.beginPath(); var on = false;
      hist.forEach(function (p) { if (p.t < t0) return; var v = q.get(p), xx = x1 - (t1 - p.t) / SPAN * (x1 - x0), yy = y1 - clamp((v - q.lo) / (q.hi - q.lo), -0.02, 1.02) * (y1 - y0); if (!on) { c.moveTo(xx, yy); on = true; } else c.lineTo(xx, yy); });
      c.stroke();
    });
    c.restore();
    series.forEach(function (q) { var yy = y1 - clamp((q.get(hist[hist.length - 1]) - q.lo) / (q.hi - q.lo), 0, 1) * (y1 - y0); c.fillStyle = q.color; c.beginPath(); c.moveTo(x1 + 0.5 * k, yy); c.lineTo(x1 + 7 * k, yy - 4 * k); c.lineTo(x1 + 7 * k, yy + 4 * k); c.closePath(); c.fill(); });
  }
  function P(lo, hi, unit, color, f, dec) { return { lo: lo, hi: hi, unit: unit, color: color, get: f, dec: dec || 0 }; }
  function G(k) { return function (p) { return p[k]; }; }
  var TR = {
    c8trC: [P(0, 950, '℃', '#b8321f', G('tOut')), P(0, 700, '℃', '#27407e', G('tTo')), P(0, 300, '℃', '#2d7a36', G('tCo')), P(0, 60, '℃', '#8a5a14', G('tCi'))],
    c8trL: [P(-2, 2, '%/s', '#b8321f', G('lr'), 1), P(0, 700, 'MW', '#27407e', G('th')), P(0, 45, 'MW', '#2d7a36', G('dH'))],
    c8trN: [P(-8, 1, 'lg', '#b8321f', G('lgN')), P(0, 120, '%', '#27407e', G('nP')), P(0, 2.5, '比', '#2d7a36', G('xe'), 1), P(0, 100, '%', '#8a5a14', G('ri'))],
    c8trP: [P(0, 950, '℃', '#b8321f', G('tOut')), P(0, 700, '℃', '#27407e', G('tIn')), P(0, 1500, '℃', '#2d7a36', G('tF')), P(0, 1100, '℃', '#8a5a14', G('tG'))],
    c8trZ: [P(0, 8, 'MPa', '#b8321f', G('p'), 1), P(0, 500, 'kg/s', '#27407e', G('flow')), P(0, 110, '%', '#2d7a36', G('inv')), P(0, 100, '%', '#8a5a14', G('tank'))],
    c8trQ: [P(0, 45, 'MW', '#b8321f', G('dH')), P(0, 6, 'MW', '#27407e', G('vcs'), 1), P(0, 1100, '℃', '#2d7a36', G('tG'))],
    c8trS: [P(0, 700, '℃', '#b8321f', G('tTo')), P(0, 700, '℃', '#27407e', G('tRo')), P(0, 700, '℃', '#2d7a36', G('tCo')), P(0, 700, '℃', '#8a5a14', G('tRh'))],
    c8trF: [P(0, 400, 'MW', '#b8321f', G('qPc')), P(0, 60, '℃', '#27407e', G('tCi')), P(0, 4, '台', '#2d7a36', G('fanN'))],
    c8trB: [P(0, 100, '%', '#b8321f', G('by')), P(0, 4000, 'rpm', '#27407e', G('rpm')), P(0, 700, '℃', '#2d7a36', G('tTo'))],
    c8trG: [P(0, 300, 'MW', '#b8321f', G('mw')), P(0, 4000, 'rpm', '#27407e', G('rpm')), P(0, 700, 'MWt', '#2d7a36', G('th'))],
    c8trT: [P(0, 4000, 'rpm', '#b8321f', G('rpm')), P(0, 10, 'mm/s', '#27407e', G('vib')), P(-300, 300, 'MW', '#2d7a36', G('netW')), P(0, 300, 'MW', '#8a5a14', G('mw'))],
    c8trA: [P(0, 120, '%', '#b8321f', G('nP')), P(0, 950, '℃', '#27407e', G('tOut')), P(0, 8, 'MPa', '#2d7a36', G('p'), 1), P(0, 500, 'kg/s', '#8a5a14', G('flow'))],
    c8trY: [P(0, 120, '%', '#b8321f', G('nP')), P(0, 1500, '℃', '#27407e', G('tF')), P(0, 100, '%', '#2d7a36', G('rss')), P(0, 100, '%', '#8a5a14', G('ri'))]
  };

  /* ---------------- 表示 ---------------- */
  function vis(id) { var e = $(id); return e && e.style.display !== 'none'; }
  function cur(g) {
    return {
      nP: g.powerFrac * 100, lgN: Math.log10(Math.max(g.powerFrac, 1e-10)), xe: g.xeRel, iR: g.iRel, ri: g.rodIn * 100, ro: g.rodOut * 100, rss: g.rss * 100,
      th: g.thermalMW, dH: g.decayFrac * MWT, lr: g.logRate, tF: g.tFuel, tG: g.tGraph, tIn: g.tCoreIn, tOut: g.tCoreOut, dT: g.tCoreOut - g.tCoreIn,
      p: g.p, flow: g.flow, inv: g.inv * 100, invT: g.invTarget * 100, tank: g.tank / 1.5 * 100, vcs: g.vcsMW || 0,
      tTo: g.tTurbOut, tRo: g.tRecOut, tRh: g.tRecHp, tCo: g.tCompOut, tCi: g.tCompIn, qPc: g.qPrecool, fanN: g.precoolFans, by: g.bypass * 100,
      wT: g.wT, wC: g.wC, netW: g.netW, mw: g.elecMW, rpm: g.rpm, vib: M.vib, brgT: M.brgT
    };
  }
  function render() {
    var sim = S(); if (!sim) return; var g = sim.getState();
    var tab = ['nisTab', 'priTab', 'sgTab', 'tbTab', 'safTab', 'recTab'].filter(vis)[0]; if (!tab) return;
    var root = $(tab), n = Math.max(g.powerFrac, 1e-12), lgS = clamp(Math.log10(n * 1e9), 0, 6), per = g.period > 0 && g.period < 9999 ? g.period : null;
    var NUM = cur(g);
    NUM.su1 = lgS; NUM.su2 = clamp(lgS - 0.03, 0, 6); NUM.pa = NUM.nP * 1.01; NUM.pb = NUM.nP; NUM.pc = NUM.nP * 0.99;
    var rp = g.rhoPcm; NUM.rRod = rp.rods; NUM.rXe = rp.xe; NUM.rFu = rp.fuel; NUM.rMo = rp.mod; NUM.rTot = rp.total;
    var V = {};
    Object.keys(NUM).forEach(function (k) { V[k] = fmt(NUM[k], /^(su|xe|iR|p|vcs|lr)$/.test(k) ? 2 : /^(nP|pa|pb|pc|tCi|rTot|vib)$/.test(k) ? 1 : 0); });
    V.suC = n < 1e-3 ? fmt(n * 1e9) : '------'; V.sur = per ? fmt(26 / per, 2) : '0.00'; V.per = per ? fmt(per) : '∞';
    V.toSet = fmt(g.tOutSet); V.ldRef = fmt(g.loadRef || 0); V.grid = '60.00'; V.amb = fmt(g.tAmb); V.why = g.scramReason || '—';
    V.qRec = fmt(Math.max(0, g.flowMain * 5.193 * (g.tRecHp - g.tCompOut) / 1000)); V.eRec = fmt(g.tTurbOut > g.tCompOut + 1 ? (g.tRecHp - g.tCompOut) / (g.tTurbOut - g.tCompOut) * 100 : 0, 1);
    V.eta = fmt(g.thermalMW > 1 ? g.elecMW / g.thermalMW * 100 : 0, 1);
    var t1 = [NUM.nP, per || 0, g.tCoreOut, g.tFuel, g.p, g.p, g.flow], u1 = ['%', 's', '℃', '℃', 'MPa', 'MPa', 'kg/s'], d1 = [1, 0, 0, 0, 2, 2, 0];
    SD1.forEach(function (row, k) { V[row[2]] = k === 7 ? (g.tgTripped ? 'トリップ' : '運転') : (k === 1 && !per) ? '∞ s' : fmt(t1[k], d1[k]) + ' ' + u1[k]; });
    PPSHold.nums(sim, V);
    [].forEach.call(root.querySelectorAll('[data-bv]'), function (el) { var k = el.dataset.bv; if (k in V && el.textContent !== String(V[k])) el.textContent = V[k]; });
    [].forEach.call(root.querySelectorAll('[data-bm]'), function (el) { var k = el.dataset.bm; if (k in NUM) el.style.left = clamp((NUM[k] - +el.dataset.lo) / (+el.dataset.hi - +el.dataset.lo) * 100, 0, 100) + '%'; });
    var rt = sim.rodTarget || [g.rodIn, g.rodOut], A = g.alarms;
    var O = {
      riI: rt[0] > g.rodIn + 0.001, riO: rt[0] < g.rodIn - 0.001, roI: rt[1] > g.rodOut + 0.001, roO: rt[1] < g.rodOut - 0.001, rsI: false, rsO: false,
      rA: g.rodAuto, rM: !g.rodAuto, blk: g.rodBlock, ivA: g.invAuto, ivM: !g.invAuto, byA: g.bypassAuto, byM: !g.bypassAuto,
      scsOn: g.scs, scsOff: !g.scs, vcsOn: true, sfcOn: g.sfc, sfcOff: !g.sfc, tgTr: g.tgTripped, brkOn: g.brk, brkOff: !g.brk,
      scOn: g.scram, scRdy: !g.scram, rssOn: g.rssTripped, rssRdy: !g.rssTripped, rssLf: g.rssLift
    };
    PPPrLamps.set(O, [101, 100, 99].map(function (k) { return g.powerFrac * k; }), 105, 110, g.scram, /中性子出力 高/.test(g.scramReason || ''));   // 105 % = 引抜阻止、110 % = スクラム
    Object.assign(O, {
      anN1: A.N_HI, anN2: A.PERIOD, anN3: g.logRate > 1, anN4: lgS > 5.4 && n < 1e-3, anN5: !g.rodAuto, anN6: g.rodBlock, anN7: g.rssTripped, anN8: g.scram,
      anZ1: A.P_HI, anZ2: A.P_LO, anZ3: A.FLOW_LO, anZ4: !g.invAuto, anZ5: A.TANK_LO, anZ6: g.tank > 1.35, anZ7: Math.abs(g.inv - g.invTarget) > 0.05, anZ8: A.T_OUT_HI,
      anQ1: g.scs, anQ2: true, anQ3: g.tGraph > 1000, anQ4: A.FUEL_HI, anQ5: g.scs && g.decayFrac > 0.002, anQ6: g.tCoreOut - g.tCoreIn > 330, anQ7: g.tCoreIn > 620, anQ8: g.tCoreOut < 800 && g.powerFrac > 0.5,
      anF1: g.precoolFans < 4 && g.precoolFans > 0, anF2: g.precoolFans === 0, anF3: g.tCompIn > 40, anF4: g.thermalMW > 50 && g.precoolFans < 2, anF5: !g.fanOn[0], anF6: !g.fanOn[1], anF7: !g.fanOn[2], anF8: !g.fanOn[3], anF9: g.tCompIn < 15 && g.flow > 10, anFA: (g.tCompOut || 0) > 160 && g.precoolFans < 4, anFB: (g.qPrecool || 0) > 340, anFC: A.AMB_HI,
      anB1: g.bypass > 0.02, anB2: !g.bypassAuto, anB3: (g.tTurbOut || 0) > 620, anB4: (g.tTurbOut || 0) > 640, anB5: g.bypass > 0.95, anB6: g.tTurbOut > g.tCompOut + 1 && (g.tRecHp - g.tCompOut) / (g.tTurbOut - g.tCompOut) < 0.9 && g.flowMain > 50, anB7: g.tCoreIn > 610, anB8: g.tCoreIn < 560 && g.powerFrac > 0.5, anB9: g.rpm > 3780,
      anC1: M.vib > 7, anC2: M.brgT > 90, anC3: g.rpm > 3960, anC4: g.rpm > 1200 && g.rpm < 2400, anC5: M.vib > 9, anC6: M.brgT > 110, anC7: g.rpm < 300 && g.rpm > 1, anC8: (g.tCompOut || 0) > 160, anC9: g.wC > 260, anCA: g.tCoreOut > 870, anCB: g.wT < 50 && g.rpm > 3000, anCC: g.bypass > 0.3 && g.rpm > 3000,
      anG1: !g.brk, anG2: g.tgTripped, anG3: g.sfc, anG4: g.brk && g.elecMW < -1, anG5: g.elecMW > 290, anG6: A.STEP_OUT,
      anA1: g.scram, anA2: g.rssTripped, anA3: A.N_HI, anA4: A.PERIOD, anA5: A.P_HI, anA6: A.P_LO, anA7: A.FLOW_LO, anA8: g.tgTripped
    });
    SD1.forEach(function (row, k) { O[row[2] + 'L'] = !!g.trips[k]; });   // スクラムの設定値を超えた信号。スクラムの後は、働いた信号だけが復帰まで残る
    for (var j = 1; j <= 4; j++) { O['fn' + j + 'On'] = g.fanOn[j - 1]; O['fn' + j + 'Off'] = !g.fanOn[j - 1]; }
    [].forEach.call(root.querySelectorAll('.anng:not([data-fill])'), function (gd) {   // 最後の段の端数だけ予備窓で埋める (空の段は作らない)
      gd.dataset.fill = '1'; var n = gd.children.length;
      while (n % 4) { var sp = document.createElement('span'); sp.className = 'spare'; gd.appendChild(sp); n++; }
    });
    PPSHold.lamps(sim, O);
    [].forEach.call(root.querySelectorAll('[data-bo]'), function (el) { var k = el.dataset.bo; if (k in O) el.classList.toggle('on', !!O[k]); });
    if (tab === 'tbTab' && window.PPDial) {
      PPDial.set('c8dHz', g.brk ? 60 : g.rpm / 60); PPDial.set('c8dKv', g.rpm > 3400 ? 21 : 0); PPDial.set('c8dMW', g.elecMW);
      var nd = $('c8syncN'); if (nd) nd.setAttribute('transform', 'rotate(' + (g.brk ? 0 : M.phase).toFixed(1) + ' 50 50)');
    }
    if (tab === 'recTab') {
      var ev = $('c8ev'); if (ev) PPPut.H(ev, g.events.slice().reverse().map(function (e) { return window.gthtrHms(e.t) + ' ' + e.msg; }).join('<br>') + (msg ? '<br>' + msg : ''));
      TR.c8trR = PENS.filter(function (p, k) { return penOn[k]; }).map(function (p) { return P(p[2], p[3], p[1], p[4], G(p[5]), p[1] === 'MPa' || p[1] === '比' ? 1 : 0); });
    }
    [].forEach.call(root.querySelectorAll('canvas'), function (cv) { if (TR[cv.id]) drawTrend(cv, TR[cv.id]); });
  }

  var lastSimT = null, auxSim = null;
  setInterval(function () {
    var sim = S(); if (!sim) return; var g = sim.getState();
    if (sim !== auxSim) { if (auxSim) { resetAux(sim); hist.length = 0; lastSimT = g.t; } auxSim = sim; }
    var dt = lastSimT == null ? 0 : clamp(g.t - lastSimT, 0, 30); lastSimT = g.t;
    if (dt > 0) step(dt);
    if (!hist.length || g.t - hist[hist.length - 1].t >= 1 || g.t < hist[hist.length - 1].t) {
      if (hist.length && g.t < hist[hist.length - 1].t) hist = [];
      var c = cur(g); c.t = g.t; c.lgN = Math.log10(Math.max(g.powerFrac, 1e-10)); hist.push(c);
      if (hist.length > SPAN + 10) hist.shift();
    }
    render();
  }, 250);
  // タブを開いたらすぐ中身を書く(次の 0.25 秒を待つと、空の表示が一瞬見え、窓の数字の位置合わせ js/bezel.js も空のまま測ってずれる)
  document.addEventListener('click', function () { setTimeout(function () { if (S()) render(); }, 0); }, true);
  window.__g10bop = { M: M, act: act };
})();
