/* 所内母線 (高圧 6.6 kV 級) の電圧と、高圧電動機の直入れ起動 (全号機共通)
 *
 * 2026-12-19 4〜7号機 (BN-800 / CANDU 6 / VVER-1200 / GTHTR300) も対象に加えた。
 * 2026-12-14 ユーザーの指示「ポンプなどをすべて同時に始動できてしまうが、リアルではない」
 * 「系統電圧が低下してしまうとか」「画面に出すものは作りたくない」「ポンプは全号機に対応させて」。
 * 画面には何も足さず、各号機の BOP の内部の動きとしてだけ扱う (結果は各号機の警報・メッセージ欄に出る)。
 *
 * モデル (誘導電動機の直入れ起動):
 *  - 起動電流は定格の約 6 倍 (拘束電流)。回転が定格の 85% 付近までほぼ一定で、そこから定格電流まで下がる。
 *    起動中の容量 S = 6 × P / (η·cosφ) × (電流比)。起動時の力率は低く (0.2〜0.3) ほぼ無効電力なので、
 *    母線の電圧降下は ΔV ≒ ΣS / 母線の短絡容量 で近似する。
 *  - 加速: 電動機トルク ∝ V²、ポンプ・送風機の負荷トルク ∝ 回転²。
 *    ds/dt = (V² − 0.35·s²) / (0.65·t0)  (t0 = 定格電圧での起動時間。V=1 で約 t0 で定格に達する)
 *    電圧が低いと加速が遅れ、V² < 0.35·s² では途中で止まる (失速)。
 *  - 所内母線は区分 (A/B、1号機は A〜D、非常用は SA/SB…) に分かれ、区分ごとに所内変圧器から受電する。
 *    電圧降下は同じ区分で同時に起動した電動機の分だけ足し合わさる (ssc は 1 区分の短絡容量)。
 *  - 起動が長引くと (2.5·t0 または t0+15 秒の長い方)、過電流継電器 (51) が動作してその電動機を止める。
 *  - 区分の電圧が 78% を 3 秒下回ると、不足電圧継電器 (27) が動作してその区分の高圧電動機をまとめて止める。
 *  - 発電機が並列中 (所内変圧器から受電) は AVR が励磁を上げて電圧を戻す (最大 +5%、時定数 1.5 秒)。
 *    並列前 (起動変圧器から受電) は戻らない (変圧器のタップ切換は遅く、起動の数秒には効かない)。
 *  - 定格出力・起動時間・短絡容量は、各号機と同じ規模の発電所の一般的な値からの概算 (実機の設計値ではない)。
 *  - 起動の判定は「運転の指令が 切→入 に変わった」こと。押した時も、自動起動・予備機起動も同じに扱う。
 *  - 各号機の運転フラグ (指令) は変えない。回転が 85% に届くまで流量を出さないのは js/drive.js (2026-12-26)。止める時だけ、その号機の止め方で止める。
 */
(function (global) {
  'use strict';

  var K_LR = 6.0;           // 拘束電流 / 定格電流
  var ETA_PF = 0.95 * 0.88; // 定格時の効率 × 力率
  var UV_LEVEL = 0.78, UV_DELAY = 3.0;   // 不足電圧継電器 (27): 78% / 3 秒
  var AVR_MAX = 0.05, AVR_TAU = 1.5;     // AVR による電圧の戻り (並列中のみ)
  var LOAD_T = 0.35;                      // 定格回転での負荷トルク (電動機の起動トルクに対する比。ポンプ・送風機の 2 乗特性)

  function arr(get) { return function (inst) { var a = get(inst); return a || []; }; }

  // 配列の各要素 {run} を電動機にする
  // 母線区分は既定で A/B 交互 (1 台目 A、2 台目 B …)。secs を渡すとその区分 (配列なら順に繰り返す)
  function runList(prefix, names, kW, t0, getArr, secs) {
    var S = secs || ['A', 'B'];
    return names.map(function (nm, i) {
      return {
        id: prefix + (i + 1), name: nm, kW: kW, t0: t0, sec: S[i % S.length],
        on: function (inst) { var a = getArr(inst); return !!(a && a[i] && a[i].run); },
        stop: function (inst) { var a = getArr(inst); if (a && a[i]) a[i].run = false; }
      };
    });
  }
  function fc(inst) { return inst._fc && inst._fc.state; }
  function names(base, n, sfx) { var o = []; for (var i = 0; i < n; i++) o.push(base + (sfx ? sfx[i] : (i + 1))); return o; }

  // ---- 号機ごとの高圧電動機の表 (kW: 定格出力 [kW] / t0: 定格電圧での起動時間 [s]) ----
  var PLANTS = {
    // 1号機 RBMK-1000: 主循環ポンプ 8 台 (約 5.5 MW)、給水ポンプ (電動 約 5.6 MW)
    rbmk: {
      ssc: 300,
      motors: function (inst) {
        var L = [];
        (inst.mcp || []).forEach(function (m, i) {
          L.push({ id: 'mcp' + (i + 1), name: '主循環ポンプ P-' + (i + 1), kW: 5500, t0: 12, sec: (i < 4 ? 'AB' : 'CD')[i % 2],
            on: function (b) { return !!(b.mcp[i] && b.mcp[i].prev); },
            stop: function (b, pumps) { if (pumps) pumps[i] = 0; } });
        });
        L = L.concat(runList('fw', names('給水ポンプ ПЭН-', (inst.fw || []).length), 5600, 10, function (b) { return b.fw; }, ['A', 'B', 'C', 'D']));
        L = L.concat(runList('cp', names('復水ポンプ КЭН-', (inst.cp || []).length), 1600, 6, function (b) { return b.cp; }, ['A', 'B', 'C', 'D']));
        L = L.concat(runList('cw', names('循環水ポンプ ', (inst.cw || []).length), 2500, 10, function (b) { return b.cw; }, ['A', 'B', 'C', 'D']));
        L = L.concat(runList('mu', names('補給水ポンプ ', (inst.mu || []).length), 200, 2, function (b) { return b.mu; }));
        L = L.concat(runList('sdc', names('停止時冷却ポンプ ', (inst.sdc || []).length), 500, 3, function (b) { return b.sdc; }, ['A', 'B', 'C', 'D']));
        L = L.concat(runList('eccs', names('ECCS ポンプ ', (inst.eccs && inst.eccs.p || []).length), 1600, 6, function (b) { return b.eccs && b.eccs.p; }, ['SA', 'SB', 'SC']));
        return L;
      },
      online: function (inst) { return !!(inst.tb && inst.tb.brk); },
      msg: function (inst, t) { inst._event(t); }
    },
    // 2号機 PWR 4 ループ: 一次冷却材ポンプ 4 台 (約 6.6 MW)。主給水ポンプはタービン駆動なので母線にかからない
    pwr: {
      ssc: 350,
      motors: function (inst) {
        var L = [];
        for (var i = 0; i < 4; i++) (function (i) {
          L.push({ id: 'rcp' + (i + 1), name: '一次冷却材ポンプ RCP-' + (i + 1), kW: 6600, t0: 20, sec: 'AB'[i % 2],
            on: function (b) { return !!(b.loopRcpOn ? b.loopRcpOn[i] : (b.sim.pumpsCommanded > i)); },
            stop: function (b) {
              if (typeof b._motorTripHook === 'function') { b._motorTripHook('rcp', i); return; }
              if (typeof global.rcpTripHook === 'function') { global.rcpTripHook('rcp', i); return; }
              if (b.loopRcpOn) b.loopRcpOn[i] = false;
              b.sim.setPumpsRunning(Math.max(0, b.sim.pumpsCommanded - 1));
            } });
        })(i);
        L.push({ id: 'smfp', name: '起動給水ポンプ S-MFP', kW: 4000, t0: 10, sec: 'B',
          on: function (b) { return !!b.mfwStartPump; }, stop: function (b) { b.mfwStartPump = false; } });
        L = L.concat(runList('cp', names('復水ポンプ CP-', (inst.cp || []).length), 2000, 7, function (b) { return b.cp; }));
        L = L.concat(runList('cw', names('循環水ポンプ CWP-', (inst.cond && inst.cond.cw || []).length), 3000, 12, function (b) { return b.cond && b.cond.cw; }));
        L = L.concat(runList('mu', names('補給水ポンプ ', (inst.mu || []).length), 150, 2, function (b) { return b.mu; }));
        L = L.concat(runList('ccw', names('原子炉補機冷却水ポンプ ', 2, 'AB'), 700, 4, function (b) { return b.safe && b.safe.ccw; }, ['SA', 'SB']));
        L = L.concat(runList('sw', names('海水ポンプ ', 2, 'AB'), 1000, 6, function (b) { return b.safe && b.safe.sw; }, ['SA', 'SB']));
        [['si', '安全注入ポンプ', 1200, 5, 'siCmd', 'SA'], ['rhr', '余熱除去ポンプ', 500, 4, 'rhrCmd', 'SB'], ['cvs', '格納容器スプレイポンプ', 800, 5, 'cvsCmd', 'SA']].forEach(function (d) {
          L.push({ id: d[0], name: d[1], kW: d[2], t0: d[3], sec: d[5],
            on: function (b) { return !!b.sim[d[4]]; }, stop: function (b) { b.sim.stopSafety(d[0]); } });
        });
        return L;
      },
      online: function (inst) { return !!(inst.tb && inst.tb.brk); },
      msg: function (inst, t) { inst._msg(t); }
    },
    // 3号機 BWR-5: 再循環ポンプ 2 台 (約 4 MW、低速起動)、給水ポンプ C は電動 (A/B はタービン駆動として母線にかけない)
    bwr: {
      ssc: 300,
      motors: function (inst) {
        var L = [];
        [0, 1].forEach(function (i) {
          L.push({ id: 'recirc' + (i + 1), name: '再循環ポンプ ' + 'AB'[i], kW: 4000, t0: 15, sec: 'AB'[i],
            on: function (b) { return !!(b.sim.pumpOn && b.sim.pumpOn[i]); }, stop: function (b) { b.sim.stopRecircPump(i); } });
        });
        L.push({ id: 'rfpC', name: '給水ポンプ FWP-C (電動)', kW: 5500, t0: 10, sec: 'B',
          on: function (b) { return !!(b.sim.feedPumpOn && b.sim.feedPumpOn[2]); }, stop: function (b) { b.sim.stopFeedPump(2); } });
        [0, 1].forEach(function (i) {
          L.push({ id: 'crd' + (i + 1), name: 'CRD ポンプ ' + 'AB'[i], kW: 250, t0: 2, sec: 'AB'[i],
            on: function (b) { return !!(b.sim.crdPumpOn && b.sim.crdPumpOn[i]); }, stop: function (b) { b.sim.stopCrdPump(i); } });
        });
        L = L.concat(runList('cp', names('復水ポンプ CP-', (fc(inst) && fc(inst).cp || []).length), 2000, 7, function (b) { return fc(b).cp; }));
        L = L.concat(runList('cw', names('循環水ポンプ CWP-', (fc(inst) && fc(inst).cond.cw || []).length), 3000, 12, function (b) { return fc(b).cond.cw; }));
        L = L.concat(runList('mu', names('補給水ポンプ ', 2), 150, 2, function (b) { return fc(b).mu; }));
        L = L.concat(runList('rwcu', names('RWCU ポンプ ', 2, 'AB'), 300, 3, function (b) { return b.rwcu && b.rwcu.pumps; }));
        L = L.concat(runList('rhr', names('RHR ポンプ ', 2, 'AB'), 1000, 5, function (b) { return b.rhr && b.rhr.pumps; }, ['SA', 'SB']));
        L = L.concat(runList('rcw', names('原子炉補機冷却水ポンプ ', 2, 'AB'), 800, 4, function (b) { return b.safe && b.safe.rcw; }, ['SA', 'SB']));
        L = L.concat(runList('rsw', names('原子炉補機冷却海水ポンプ ', 2, 'AB'), 900, 6, function (b) { return b.safe && b.safe.rsw; }, ['SA', 'SB']));
        return L;
      },
      online: function (inst) { return !!(inst._tb && inst._tb.state.brk); },
      msg: function (inst, t) { inst._maint.pushMsg(t, inst.t); }
    },
    // 8号機 石炭 600 MW: 誘引・押込・一次通風機 (大慣性で起動が長い)、ミル、起動用電動給水ポンプ。主給水ポンプはタービン駆動
    steam: {
      ssc: 300,
      motors: function (inst) {
        var L = [];
        [['idfA', '誘引通風機 IDF-A', 4500], ['idfB', '誘引通風機 IDF-B', 4500], ['fdfA', '押込通風機 FDF-A', 2800], ['fdfB', '押込通風機 FDF-B', 2800]].forEach(function (d) {
          L.push({ id: d[0], name: d[1], kW: d[2], t0: 25, sec: d[0].slice(-1),
            on: function (b) { return !!(b.sim.fans && b.sim.fans[d[0]]); }, stop: function (b) { b.sim.stopFan(d[0]); } });
        });
        L = L.concat(runList('paf', names('一次通風機 PAF-', 2), 2000, 18, function (b) { return b.coal && b.coal.paf; }));
        L = L.concat(runList('mill', ['A', 'B', 'C', 'D', 'E'].map(function (x) { return 'ミル ' + x; }), 600, 8, function (b) { return b.coal && b.coal.mills; }, ['A', 'B', 'A', 'B', 'A']));
        L.push({ id: 'mbfp', name: '電動給水ポンプ M-BFP', kW: 6000, t0: 10, sec: 'A',
          on: function (b) { return !!b.mbfpRun; }, stop: function (b) { b.mbfpRun = false; } });
        L = L.concat(runList('fgdcp', names('脱硫 循環ポンプ ', 3), 1000, 6, function (b) { return b.aqcs && b.aqcs.fgd && b.aqcs.fgd.circPumps; }, ['A', 'B', 'A']));
        L = L.concat(runList('cp', names('復水ポンプ CP-', (fc(inst) && fc(inst).cp || []).length), 1500, 6, function (b) { return fc(b).cp; }));
        L = L.concat(runList('cw', names('循環水ポンプ CWP-', (fc(inst) && fc(inst).cond.cw || []).length), 2500, 12, function (b) { return fc(b).cond.cw; }));
        L = L.concat(runList('mu', names('補給水ポンプ ', 2), 150, 2, function (b) { return fc(b).mu; }));
        return L;
      },
      online: function (inst) { return !!(inst._tb && inst._tb.state.brk); },
      msg: function (inst, t) { inst._maint.pushMsg(t, inst.t); }
    },
    // 9号機 GTCC M701JAC 1 軸: HRSG 給水ポンプ (電動 約 4.5 MW)
    gtcc: {
      ssc: 250,
      motors: function (inst) {
        var L = [];
        L = L.concat(runList('bfp', names('HRSG 給水ポンプ BFP-', 2), 4500, 10, function (b) { return b.bfp; }));
        L = L.concat(runList('cp', names('復水ポンプ CEP-', (fc(inst) && fc(inst).cp || []).length), 1200, 6, function (b) { return fc(b).cp; }));
        L = L.concat(runList('cw', names('循環水ポンプ ', (fc(inst) && fc(inst).cond.cw || []).length), 2000, 10, function (b) { return fc(b).cond.cw; }));
        L = L.concat(runList('mu', names('補給水ポンプ ', 2), 150, 2, function (b) { return fc(b).mu; }));
        L = L.concat(runList('ccw', names('閉回路冷却水ポンプ CCW-', 2, 'AB'), 400, 3, function (b) { return b.aux && b.aux.ccw; }));
        return L;
      },
      online: function (inst) { return !!(inst._tb && inst._tb.state.brk); },
      msg: function (inst, t) { inst._maint.pushMsg(t, inst.t); }
    },
    // 10号機 揚水: 所内の電動機は小さい (主機の揚水起動は SFC/同期始動で直入れではないので含めない)
    hydro: {
      ssc: 120,
      motors: function (inst) {
        var L = [];
        L = L.concat(runList('opu', names('圧油ポンプ ', 2), 150, 2, function (b) { return b.aux.opu.pumps; }));
        L = L.concat(runList('cw', names('冷却水ポンプ ', 2), 300, 3, function (b) { return b.aux.cw.pumps; }));
        L = L.concat(runList('sump', names('排水ポンプ ', 2), 100, 2, function (b) { return b.aux.sump.pumps; }));
        L = L.concat(runList('cmp', names('空気圧縮機 ', 2), 100, 2, function (b) { return b.aux.air.cmp; }));
        return L;
      },
      online: function (inst) { return !!(inst.sim && (inst.sim.synchronized || inst.sim.breakerClosed)); },
      msg: function (inst, t) { inst._maint.pushMsg(t, inst.t); }
    }
  };


  // ---- 4〜7号機 (別ページの単独エンジン。運転台数を数で持つ機器は「k 台目」を 1 台の電動機として扱う) ----
  // 定格・起動時間は同規模の発電所の一般的な値からの概算 (実機の設計値ではない)
  function cnt(prefix, nm, n, kW, t0, get, set, secs) {
    var L = [], S = secs || ['A', 'B'];
    for (var k = 0; k < n; k++) (function (k) {
      L.push({ id: prefix + (k + 1), name: nm + (k + 1), kW: kW, t0: t0, sec: S[k % S.length],
        on: function (b) { return (get(b) | 0) > k; },
        stop: function (b) { var c = get(b) | 0; if (c > k) { set(b, c - 1); return prefix + c; } } });   // 台数を 1 減らす (止まるのは数の上で最後の 1 台として数える)
    })(k);
    return L;
  }
  function flag(id, nm, kW, t0, sec, get, stop) { return { id: id, name: nm, kW: kW, t0: t0, sec: sec, on: function (b) { return !!get(b); }, stop: stop }; }
  function ev(inst, t) { inst._event('BUS', t); }
  function brk(inst) { return !!inst.brk; }
  var P710 = {
    // 4号機 BN-800: ГЦН-1/ГЦН-2 は可変速 (周波数変換器) なので起動電流は小さい (klr)。主給水ポンプ ПЭН は電動
    bn800: { ssc: 300, online: brk, msg: ev, motors: function () {
      var L = [];
      for (var i = 0; i < 3; i++) (function (i) {
        L.push({ id: 'p1' + i, name: 'ГЦН-1-' + (i + 1), kW: 4000, t0: 20, klr: 1.6, sec: 'ABA'[i], on: function (b) { return !!b.pumpOn[i]; }, stop: function (b) { b.pumpStop(i); } });
        L.push({ id: 'p2' + i, name: 'ГЦН-2-' + (i + 1), kW: 2000, t0: 15, klr: 1.6, sec: 'BAB'[i], on: function (b) { return !!b.pump2On[i]; }, stop: function (b) { b.pump2Stop(i); } });
      })(i);
      L = L.concat(cnt('fw', '主給水ポンプ ПЭН-', 3, 8000, 12, function (b) { return b.feedOn; }, function (b, k) { b.feedPumps(k); }));
      L.push(flag('cw', '循環水ポンプ', 3000, 12, 'B', function (b) { return b.cwOn; }, function (b) { b.setCW(false); }));
      return L;
    } },
    // 5号機 CANDU 6: 1 次冷却材ポンプ HTP 4 台 (約 6.7 MW、直入れ)。主給水ポンプは電動
    candu6: { ssc: 320, online: brk, msg: ev, motors: function () {
      var L = [];
      for (var i = 0; i < 4; i++) (function (i) {
        L.push({ id: 'htp' + i, name: 'HTP-' + (i + 1), kW: 6700, t0: 20, sec: 'AB'[i % 2], on: function (b) { return !!b.pumpOn[i]; }, stop: function (b) { b.pumpStop(i); } });
      })(i);
      L = L.concat(cnt('fw', '主給水ポンプ ', 3, 6000, 12, function (b) { return b.feedPumps; }, function (b, k) { b.setFeedPumps(k); }));
      L.push(flag('cw', '循環水ポンプ', 3000, 12, 'B', function (b) { return b.cwOn; }, function (b) { b.setCW(false); }));
      L.push(flag('sdc', '停止時冷却ポンプ', 500, 4, 'A', function (b) { return b.sdcOn; }, function (b) { b.sdcOn = false; }));
      return L;
    } },
    // 6号機 VVER-1200: ГЦН-1391 4 台 (約 6.8 MW、直入れ)、主給水ポンプ ПЭН (電動)、補助給水
    vver1200: { ssc: 350, online: brk, msg: ev, motors: function () {
      var L = [];
      for (var i = 0; i < 4; i++) (function (i) {
        L.push({ id: 'gcn' + i, name: 'ГЦН-' + (i + 1), kW: 6800, t0: 20, sec: 'AB'[i % 2], on: function (b) { return !!b.pumpOn[i]; }, stop: function (b) { b.pumpStop(i); } });
      })(i);
      L = L.concat(cnt('fw', '主給水ポンプ ПЭН-', 3, 8000, 12, function (b) { return b.feedPumps; }, function (b, k) { b.setFeedPumps(k); }));
      L.push(flag('afw', '補助給水ポンプ', 800, 5, 'SA', function (b) { return b.auxFeed; }, function (b) { b.setAuxFeed(false); }));
      L.push(flag('cw', '循環水ポンプ', 3000, 12, 'B', function (b) { return b.cwOn; }, function (b) { b.setCW(false); }));
      L.push(flag('rhr', '余熱除去ポンプ', 800, 5, 'SB', function (b) { return b.rhrOn; }, function (b) { b.rhrOn = false; }));
      return L;
    } },
    // 7号機 GTHTR300: 主系統はガスタービン直結 (起動は SFC) なので母線の電動機は前置冷却器 (乾式空冷) の送風機・停止時冷却系の循環機のみ
    gthtr300: { ssc: 250, online: brk, msg: ev, motors: function () {
      var L = cnt('fan', '前置冷却器 送風機 ', 4, 1200, 15, function (b) { return b.precoolFans; }, function (b, k) { b.setFans(k); });
      L.push(flag('scs', '停止時冷却系 循環機', 2000, 10, 'B', function (b) { return b.scs; }, function (b) { b.scs = false; }));
      return L;
    } }
  };
  for (var k710 in P710) PLANTS[k710] = P710[k710];

  function startCurrent(s, klr) {   // 起動中の電流 (定格比)
    var K = klr || K_LR;
    return s < 0.85 ? K : K - (K - 1) * (s - 0.85) / 0.15;
  }

  function stateOf(inst, cfg) {
    var st = inst._mb;
    if (!st) {
      st = { list: cfg.motors(inst), m: {}, v: 1, sv: {}, avr: 0, uvT: {} };
      st.list.forEach(function (mo) {
        var on = false; try { on = mo.on(inst); } catch (e) {}
        st.m[mo.id] = { on: on, s: on ? 1 : 0, starting: false, tStart: 0 };
      });
      Object.defineProperty(inst, '_mb', { value: st, enumerable: false, writable: true, configurable: true });
    }
    return st;
  }

  // 止める。台数で持つ機器は止めた後の台数に合わせて、止まったものとして扱う電動機を入れ替える
  function offMotor(st, mo, m, inst, pumps) {
    var r; try { r = mo.stop(inst, pumps); } catch (e) {}
    if (typeof r === 'string' && r !== mo.id && st.m[r]) {
      var o = st.m[r];
      m.on = o.on; m.s = o.s; m.starting = o.starting; m.tStart = o.tStart;
      return o;
    }
    return m;
  }

  // 無電圧の区分 { A: true, … } (無ければ null)。EDG-A → SA、EDG-B → SB、EDG-H (3 台目) → SC
  function deadSecs(inst) {
    var sf = inst && inst.safe;
    if (!sf || !sf.loopLost || !sf.edg) return null;
    var d = { A: true, B: true, C: true, D: true };
    ['SA', 'SB', 'SC'].forEach(function (k, i) { d[k] = !(sf.edg[i] && sf.edg[i].brk); });
    return d;
  }

  function update(inst, cfg, dt, pumps) {
    if (!(dt > 0)) return;
    var st = stateOf(inst, cfg), list = st.list, ssc = cfg.ssc, sk;
    var say = function (t) { try { cfg.msg(inst, t); } catch (e) {} };
    // 刻みが大きい時 (早送り) は細かく分けて計算する
    var n = Math.max(1, Math.ceil(dt / 0.25)), h = dt / n;
    for (var k = 0; k < n; k++) {
      // 指令の変化 (切→入 で起動開始、入→切 で惰性で回り下がる)
      var sumS = {};
      list.forEach(function (mo) {
        var m = st.m[mo.id], on = false;
        try { on = mo.on(inst); } catch (e) {}
        // 継電器で止めた機器は、号機の側で運転指令が切れるまで (次の刻みまでかかる号機がある) 止まったものとして扱う
        if (m.held) { if (on) on = false; else m.held = false; }
        if (on && !m.on) { m.starting = true; m.tStart = 0; }
        if (!on) { m.starting = false; m.s = Math.max(0, m.s - h * m.s / 8 - h * 0.01); }
        m.on = on;
        var sec = mo.sec || 'A';
        if (!(sec in sumS)) sumS[sec] = 0;
        if (m.starting) sumS[sec] += startCurrent(m.s, mo.klr) * mo.kW / 1000 / ETA_PF;
      });
      // 外部電源喪失 (LOOP): 常用の区分は無電圧、非常用の区分 (S で始まる) は非常用ディーゼルが並列するまで無電圧。
      // 無電圧の区分の電動機は止まり、起動もできない (号機の BOP に safe.loopLost と safe.edg[].brk がある号機だけ)
      var dead = deadSecs(inst);
      if (dead) list.forEach(function (mo) {
        var m = st.m[mo.id], sec = mo.sec || 'A';
        if (!dead[sec] || !m.on) return;
        var mm = offMotor(st, mo, m, inst, pumps);
        mm.on = false; mm.starting = false; mm.held = true;
        if (!st.deadSaid) st.deadSaid = {};
        if (!st.deadSaid[sec]) { st.deadSaid[sec] = 1; say('所内母線 ' + sec + ' 無電圧: ' + mo.name + ' ほか 停止'); }
      });
      if (!dead && st.deadSaid) st.deadSaid = null;
      if (dead && st.deadSaid) for (var ds in st.deadSaid) if (!dead[ds]) delete st.deadSaid[ds];
      // 母線区分ごとの電圧 (区分ごとに所内変圧器が別なので、電圧降下は区分の中だけで足し合わさる)
      var maxDrop = 0;
      for (var sk in sumS) maxDrop = Math.max(maxDrop, sumS[sk] / ssc);
      var online = false; try { online = cfg.online(inst); } catch (e) {}
      var avrTgt = online ? Math.min(AVR_MAX, maxDrop) : 0;
      st.avr += (avrTgt - st.avr) * (1 - Math.exp(-h / AVR_TAU));
      st.v = 1.05;
      for (sk in sumS) {
        st.sv[sk] = Math.max(0, Math.min(1.05, 1 - sumS[sk] / ssc + st.avr));
        st.v = Math.min(st.v, st.sv[sk]);
      }
      // 加速・過電流 (51)
      list.forEach(function (mo) {
        var m = st.m[mo.id];
        if (!m.starting) { if (m.on) m.s = Math.min(1, m.s + h / Math.max(mo.t0, 0.5)); return; }
        m.tStart += h;
        var vs = st.sv[mo.sec || 'A'], acc = (vs * vs - LOAD_T * m.s * m.s) / (0.65 * mo.t0);
        if (acc > 0) m.s = Math.min(1, m.s + acc * h);
        if (m.s >= 0.995) { m.s = 1; m.starting = false; return; }
        if (m.tStart > Math.max(2.5 * mo.t0, mo.t0 + 15)) {
          m.starting = false;
          var mm = offMotor(st, mo, m, inst, pumps);
          mm.on = false; mm.held = true;
          say(mo.name + ' 過電流トリップ (51): 起動渋滞 (所内母線 ' + (mo.sec || 'A') + ' 電圧 ' + Math.round(vs * 100) + '%)');
        }
      });
      // 不足電圧 (27): 区分ごと
      for (sk in st.sv) {
        if (st.sv[sk] < UV_LEVEL) st.uvT[sk] = (st.uvT[sk] || 0) + h; else st.uvT[sk] = 0;
        if (st.uvT[sk] < UV_DELAY) continue;
        st.uvT[sk] = 0;
        var tripped = [];
        list.forEach(function (mo) {
          var m = st.m[mo.id];
          if ((mo.sec || 'A') !== sk || !m.on || mo.kW < 300) return;   // 低圧の小型補機は別の母線として止めない
          var mm = offMotor(st, mo, m, inst, pumps);
          mm.on = false; mm.starting = false; mm.held = true; tripped.push(mo.name);
        });
        if (tripped.length) say('所内母線 ' + sk + ' 不足電圧 (27) 動作: ' + tripped.join('・') + ' 停止');
      }
    }
  }

  function hookProto(proto, cfg, rbmk) {
    if (!proto || proto.__mbHooked) return;
    var orig = proto.step;
    if (typeof orig !== 'function') return;
    Object.defineProperty(proto, '__mbHooked', { value: true });
    proto.step = function () {
      var t0 = this.t || 0;
      var pumps = rbmk ? arguments[1] : null;
      var r = orig.apply(this, arguments);
      var dt = (this.t || 0) - t0;
      try { update(this, cfg, dt, pumps); } catch (e) { if (global.console) console.warn('motor-bus', e); }
      return r;
    };
    // 保存を読み込んだら、電動機の状態も読み込んだ後の運転状態から作り直す。前の状態を残すと、冷態の画面へ運転中の保存を
    // 読み込んだ時に、回っている電動機を全部「いま起動した」と数え、始動電流で不足電圧 (27) が働いて止まる(1号機は読込で作り直すので不要)
    var r0 = proto.restore;
    if (typeof r0 === 'function') proto.restore = function () {
      var ok = r0.apply(this, arguments);
      if (ok) delete this._mb;
      return ok;
    };
  }

  // 起動の途中を計算へ見せる部品 (js/drive.js)。号機の step のすぐ外側に付けてから、その外側にここの計算を付ける (回転は指令を見て進める)
  if (!global.PPDrive && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./drive.js');
  function install() {
    if (global.PPDrive) global.PPDrive.install();
    var pairs = [['PwrBOP', 'PwrBOP', 'pwr'], ['BwrBOP', 'BwrBOP', 'bwr'], ['SteamBOP', 'SteamBOP', 'steam'], ['GtccBOP', 'GtccBOP', 'gtcc'], ['HydroBOP', 'HydroBOP', 'hydro']];
    pairs.forEach(function (p) {
      var api = global[p[0]];
      if (api && api[p[1]]) hookProto(api[p[1]].prototype, PLANTS[p[2]], false);
    });
    [['PowerPlantSimBN800', 'bn800'], ['PowerPlantSimCANDU6', 'candu6'], ['PowerPlantSimVVER1200', 'vver1200'], ['PowerPlantSimGTHTR', 'gthtr300']].forEach(function (p) {
      var e = global[p[0]];
      if (e && e.Simulator) hookProto(e.Simulator.prototype, PLANTS[p[1]], false);
    });
    var R = global.RbmkBOP;
    if (R && !R.__mbHooked) {
      Object.defineProperty(R, '__mbHooked', { value: true });
      var c0 = R.create, r0 = R.restore;
      R.create = function () { var b = c0.apply(this, arguments); if (global.PPDrive) global.PPDrive.rbmk(Object.getPrototypeOf(b)); hookProto(Object.getPrototypeOf(b), PLANTS.rbmk, true); return b; };
      R.restore = function () { var b = r0.apply(this, arguments); if (global.PPDrive) global.PPDrive.rbmk(Object.getPrototypeOf(b)); hookProto(Object.getPrototypeOf(b), PLANTS.rbmk, true); return b; };
    }
  }

  install();
  var api = { install: install, PLANTS: PLANTS, busV: function (inst) { return inst && inst._mb ? inst._mb.v : 1; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPMotorBus = api;
})(typeof window !== 'undefined' ? window : globalThis);
