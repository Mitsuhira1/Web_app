/*
 * power-sim / 全号機共通 BOP 基盤ライブラリ (js/bop-common.js)
 * 1号機 (js/rbmk-bop.js) の契約を 2・3・8〜10号機 (PWR / BWR / 汽力 / GTCC / 揚水) へ
 * 統一展開するための依存なし共通ヘルパ群。
 *
 * 提供機能:
 *  - 数値ヘルパ: clamp / relax / deepClone / rngNext (決定論的 Mulberry32)
 *  - 現場報告(61-01)・修理管理(61-11): createMaint
 *  - 収支会計(71-01, 千円単位): createMoney
 *  - 警報履歴(12-02)・5分自動スナップショット巻き戻し(72-01): createHistory
 *  - インターロック集約除外盤(65-01): createBypass
 *  - 蒸気サイクル共通 復水・純水・脱気器・復水器モデル: createFeedCond
 *  - 蒸気タービン共通 補機・昇速保持・振動・伸び差・同期モデル: createTurbineAux
 *  - コアエンジン シリアライズ補助: captureSimProps / restoreSimProps
 *
 * ブラウザ (window.PPBopCommon) と Node (module.exports) 両対応。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, tgt, dt, tau) {
    return v + (tgt - v) * (1 - Math.exp(-dt / Math.max(tau, 1e-6)));
  }
  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function rngNext(state) {
    var a = (state.rng = ((state.rng || 20261213) + 0x6D2B79F5) | 0);
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* ========================================================================
   * 1. 現場報告 (61-01: 固定12行) & 修理・交換 (61-11: 作業依頼→保修自動復旧)
   * ======================================================================== */
  function createMaint(cfg) {
    cfg = cfg || {};
    var equip = cfg.equip || {};
    var repairT = cfg.repairT || {};
    var repairCost = cfg.repairCost != null ? cfg.repairCost : 450; // 千円
    var faultsPerHour = cfg.faultsPerHour != null ? cfg.faultsPerHour : 0.45;
    var faultPool = cfg.faultPool || []; // [{ eq, msg }]

    var maint = {
      broken: {},
      reports: [],
      repSeq: 1,
      rng: cfg.seed || 20261213,
      faultTimer: cfg.initialFaultTimer != null ? cfg.initialFaultTimer : 1800,
      malfunctions: !!cfg.malfunctions,
      msgs: []
    };

    function pushMsg(text, simT) {
      if (!text) return;
      maint.msgs.push({ t: simT || 0, text: text });
      if (maint.msgs.length > 24) maint.msgs.shift();
    }

    function reportFault(eq, msg, simT, onFault, name, dur) {
      if (!eq) return null;
      maint.broken[eq] = true;
      var exist = maint.reports.some(function (r) { return r.eq === eq && r.st !== 'done'; });
      if (exist) return null;
      var rec = {
        id: maint.repSeq++,
        t: simT || 0,
        eq: eq,
        name: name || equip[eq] || eq,
        msg: msg || '機器異常',
        st: 'new',
        left: 0
      };
      if (dur) rec.dur = dur;   // 修理の時間 (弁など、機器ごとの表に無い物)
      maint.reports.unshift(rec);
      if (maint.reports.length > 12) maint.reports.pop();
      pushMsg('現場報告 #' + rec.id + ': ' + rec.name + ' - ' + rec.msg, simT);
      if (typeof onFault === 'function') onFault(eq, rec);
      return rec;
    }

    function workReq(rid, simT, money) {
      var rep = null;
      if (rid > 0) {
        maint.reports.forEach(function (r) { if (r.id === rid && r.st === 'new') rep = r; });
      }
      if (!rep) {
        maint.reports.forEach(function (r) { if (r.st === 'new' && !rep) rep = r; });
      }
      if (!rep) return '未対応報告なし';
      rep.st = 'fixing';
      rep.left = rep.dur || repairT[rep.eq] || 2400;
      if (money) {
        money.repair += repairCost;
        money.bal -= repairCost;
      }
      pushMsg('作業依頼発行: ' + rep.name, simT);
      return true;
    }

    function repOpen(eq, simT) {
      if (!maint.broken[eq]) return true;
      var found = maint.reports.some(function (r) { return r.eq === eq && r.st !== 'done'; });
      if (!found) reportFault(eq, '機器故障 (再起票)', simT);
      return true;
    }

    function step(dt, simT, onHealed, onRandomFault) {
      // 修理カウントダウン
      maint.reports.forEach(function (r) {
        if (r.st === 'fixing') {
          r.left -= dt;
          if (r.left <= 0) {
            r.left = 0;
            r.st = 'done';
            r.msg = '復旧';
            delete maint.broken[r.eq];
            pushMsg('修理完了: ' + r.name + ' 復旧', simT);
            if (typeof onHealed === 'function') onHealed(r.eq, r);
          }
        }
      });
      // 偶発故障ロール
      if (maint.malfunctions && faultPool.length > 0) {
        maint.faultTimer -= dt;
        if (maint.faultTimer <= 0) {
          var meanS = 3600 / Math.max(faultsPerHour, 0.05);
          maint.faultTimer = meanS * (0.45 + 1.1 * rngNext(maint));
          var cand = faultPool.filter(function (f) { return !maint.broken[f.eq]; });
          if (cand.length > 0) {
            var pick = cand[Math.floor(rngNext(maint) * cand.length)];
            var rec = reportFault(pick.eq, pick.msg, simT);
            if (rec && typeof onRandomFault === 'function') onRandomFault(pick.eq, rec);
          }
        }
      }
    }

    function serialize() {
      return {
        broken: deepClone(maint.broken),
        reports: deepClone(maint.reports),
        repSeq: maint.repSeq,
        rng: maint.rng,
        faultTimer: maint.faultTimer,
        malfunctions: maint.malfunctions
      };
    }

    function restore(d) {
      if (!d) return;
      maint.broken = deepClone(d.broken || {});
      maint.reports = deepClone(d.reports || []);
      maint.repSeq = d.repSeq || 1;
      maint.rng = d.rng || 20261213;
      maint.faultTimer = d.faultTimer != null ? d.faultTimer : 1800;
      if (d.malfunctions != null) maint.malfunctions = !!d.malfunctions;
    }

    // 弁の故障 (js/plants/pipe-valves.js) を現場報告へ。偶発故障の 入/切 も弁へ伝える
    function valves(sim, simT) {
      var P = global.PPValves || (typeof require === 'function' ? require('./plants/pipe-valves.js') : null);
      if (!P || !sim || !sim.pvFaults) return;
      sim.pvMalf = maint.malfunctions;
      P.linkMaint(sim, { broken: maint.broken, reports: maint.reports, report: function (eq, nm, msg, dur) { reportFault(eq, msg, simT, null, nm, dur); } });
    }

    return {
      state: maint,
      valves: valves,
      pushMsg: pushMsg,
      reportFault: reportFault,
      workReq: workReq,
      repOpen: repOpen,
      step: step,
      serialize: serialize,
      restore: restore
    };
  }

  /* ========================================================================
   * 2. 収支会計 (71-01: 内部単位=千円, 盤表示は ×1000 円)
   * ======================================================================== */
  function createMoney(cfg) {
    cfg = cfg || {};
    var m = {
      sales: 0,
      fuel: 0,
      chem: 0,
      repair: 0,
      bal: cfg.initialBal != null ? cfg.initialBal : 50000 // 5,000万円
    };
    var saleRate = cfg.saleKYenPerMWh != null ? cfg.saleKYenPerMWh : 11.5; // 千円/MWh
    var fuelRate = cfg.fuelKYenPerMWhTh != null ? cfg.fuelKYenPerMWhTh : 1.0;

    function charge(cat, kYen) {
      if (!kYen) return;
      if (cat === 'sales') { m.sales += kYen; m.bal += kYen; }
      else if (cat === 'fuel') { m.fuel += kYen; m.bal -= kYen; }
      else if (cat === 'chem') { m.chem += kYen; m.bal -= kYen; }
      else if (cat === 'repair') { m.repair += kYen; m.bal -= kYen; }
    }

    function step(dt, netMW, thermalOrFuelMW, chemKYenPerHr, customSaleRate) {
      var hr = dt / 3600;
      var sRate = customSaleRate != null ? customSaleRate : saleRate;
      if (netMW > 0) {
        var rev = netMW * hr * sRate;
        m.sales += rev;
        m.bal += rev;
      } else if (netMW < 0) {
        // 揚水買電など (負の netMW は買電コストとして fuel 枠へ計上)
        var buy = (-netMW) * hr * sRate;
        m.fuel += buy;
        m.bal -= buy;
      }
      if (thermalOrFuelMW > 0) {
        var fc = thermalOrFuelMW * hr * fuelRate;
        m.fuel += fc;
        m.bal -= fc;
      }
      if (chemKYenPerHr > 0) {
        var cc = chemKYenPerHr * hr;
        m.chem += cc;
        m.bal -= cc;
      }
    }

    return {
      state: m,
      charge: charge,
      step: step,
      serialize: function () { return deepClone(m); },
      restore: function (d) { if (d) Object.assign(m, deepClone(d)); }
    };
  }

  /* ========================================================================
   * 3. 警報履歴 (12-02) & 5分自動スナップショット巻き戻し (72-01)
   * ======================================================================== */
  function createHistory(cfg) {
    cfg = cfg || {};
    var maxHist = cfg.maxHist || 80;
    var snapIntervalS = cfg.snapIntervalS || 300;
    var maxSnaps = cfg.maxSnaps || 12;

    var alarmHist = [];
    var prevLv = {};
    var snapshots = [];
    var lastSnapT = 0;

    function recordAlarms(simT, alarms) {
      alarms.forEach(function (a) {
        var prev = prevLv[a.id] || 0;
        if (a.lv > 0 && prev === 0) {
          alarmHist.unshift({ t: simT, tag: a.id, msg: a.ja + ' 発生', lv: a.lv });
        } else if (a.lv === 0 && prev > 0) {
          alarmHist.unshift({ t: simT, tag: a.id, msg: a.ja + ' 復帰', lv: 0 });
        }
        prevLv[a.id] = a.lv;
      });
      if (alarmHist.length > maxHist) alarmHist.length = maxHist;
    }

    function maybeSnapshot(simT, serializerFn) {
      if (simT - lastSnapT >= snapIntervalS) {
        lastSnapT = simT;
        snapshots.push({ t: simT, data: serializerFn() });
        if (snapshots.length > maxSnaps) snapshots.shift();
      }
    }

    return {
      alarmHist: alarmHist,
      snapshots: snapshots,
      recordAlarms: recordAlarms,
      maybeSnapshot: maybeSnapshot,
      getSnapSummaries: function () { return snapshots.map(function (x, i) { return { idx: i, t: x.t }; }); },
      getSnapData: function (idx) { return snapshots[idx] ? snapshots[idx].data : null; },
      serialize: function () { return deepClone(alarmHist); },
      restore: function (arr, simT) {
        alarmHist.length = 0;
        if (Array.isArray(arr)) arr.forEach(function (x) { alarmHist.push(deepClone(x)); });
        prevLv = {};
        lastSnapT = simT || 0;
      }
    };
  }

  /* 非常用ディーゼル発電機の回転。起動すると一定の速さで上がり、設定の近くは調速機がなめらかに合わせる(前は定格の値で突然止まっていた。2026-12-30)。
   * sp = 速度設定のずれ(±5 % まで。1 回 0.5 %)。並列の試験中は、設定を上げた分だけ負荷を持つ(速度調定率 4 %)。所内だけを受け持つ時は回転数(周波数)が変わる */
  function edgStep(g, dt, rated, up, down, isl, loadIsl, loadPar) {
    if (g.run) {
      var sp = g.sp || 0, tgt = rated * (1 + (g.brk && !isl ? 0 : sp)), d = tgt - g.rpm;
      g.rpm = Math.max(0, g.rpm + Math.max(-down * dt, Math.min(up * dt, d * (1 - Math.exp(-dt / 0.8)))));
      g.brk = g.brk ? g.rpm > rated * 0.9 : g.rpm >= rated * 0.978;
      g.loadPct = g.brk ? relax(g.loadPct, isl ? loadIsl : clamp(loadPar + sp / 0.04 * 100, 0, 110), dt, 1.5) : 0;
    } else { g.rpm = Math.max(0, g.rpm - down * dt); g.brk = false; g.loadPct = Math.max(0, g.loadPct - 20 * dt); }
  }
  function edgAct(name, list) {
    var m = /^edg-sp-(up|dn)(?:-(\d))?$/.exec(name), g = m && list[m[2] ? +m[2] - 1 : 0]; if (!g) return null;
    g.sp = Math.round(clamp((g.sp || 0) + (m[1] === 'up' ? 0.005 : -0.005), -0.05, 0.05) * 1000) / 1000; return true;
  }

  /* ========================================================================
   * 4. インターロック集約除外盤 (65-01)
   * ======================================================================== */
  function createBypass(defs, cold) {
    var byp = {};
    defs.forEach(function (d) { byp[d.k] = !!cold; });
    return {
      map: byp,
      isBypassed: function (k) { return !!byp[k]; },
      act: function (name, pushMsg, simT) {
        var m = /^byp-([a-z0-9_]+)-(on|off)$/.exec(name);
        if (!m) return null;
        var k = m[1], val = m[2] === 'on';
        if (!(k in byp)) return null;
        byp[k] = val;
        if (pushMsg) pushMsg('インターロック ' + k + ': ' + (val ? '除外' : '使用'), simT);
        return true;
      }
    };
  }

  /* ========================================================================
   * 5. 蒸気サイクル共通 復水・純水・脱気器・復水器モデル
   * ======================================================================== */
  function createFeedCond(cfg) {
    cfg = cfg || {};
    var cold = !!cfg.cold;
    var hot = !!cfg.hot;
    var flowRatedTph = cfg.flowRatedTph || 2000;
    var cpCount = cfg.cpCount || 3;
    var cpRated = cfg.cpRated || 2;
    var cwCount = cfg.cwCount || 3;
    var cwRated = cfg.cwRated || 2;
    var hasDA = cfg.hasDeaerator !== false;
    var daRatedP = cfg.daRatedP || 0.72;

    var fc = {
      flowRatedTph: flowRatedTph,
      dw: { run: false, tank: 0.76, cap: 0.90, regen: 0, cond: 0.08, flow: 0 },
      cst: [0.78, 0.74],
      mu: [{ run: false }, { run: false }],
      hw: { level: cold ? -320 : 0, auto: true, valve: cold ? 0 : 0.15 },
      cp: [],
      cpFlowTph: 0,
      pol: [{ use: true, cap: 0.86, regen: 0 }, { use: false, cap: 1.0, regen: 0 }],
      secCond: 0.10,
      da: hasDA ? {
        level: cold ? 0.55 : 2.10,
        press: cold ? 0.10 : daRatedP,
        lvAuto: true, lvValve: cold ? 0 : 0.48,
        stAuto: true, stValve: cold ? 0 : 0.50
      } : null,
      cond: {
        vac: cold ? 0 : (hot ? 93.5 : 96.2),
        vp: !cold,
        vbOpen: cold,
        cw: []
      }
    };
    for (var i = 0; i < cpCount; i++) {
      fc.cp.push({ run: cold ? false : (hot ? i === 0 : i < cpRated) });
    }
    for (var j = 0; j < cwCount; j++) {
      fc.cond.cw.push({ run: cold ? false : (hot ? j === 0 : j < cwRated) });
    }

    /* 復水ポンプ・循環水ポンプの保護 (2026-12-24)。計算は pipe-valves.js の stepPumpGuard (主給水ポンプと同じ)。
     * 吐出弁 (cpD*・cwD*) がある号機は、閉じたまま 120 秒回すと締切運転の過熱で壊れる。ホットウェルが -370 mm より低いまま 20 秒回すと、キャビテーションで壊れる (時間は推定) */
    var gs = null;   // 号機の計算 (inp.sim)
    function dischOf(id) { return gs && gs.pv && gs.pv[id] ? gs.pv[id].p : 1; }
    function pumpBad(key) { return !!(gs && gs._pg && gs._pg[key] && gs._pg[key].broken); }
    function dischOpen(id) { if (gs && gs.pv && gs.pv[id] && gs.pv[id].p < 0.98 && gs.valveCmd) gs.valveCmd(id, true); }   // 起動に連動して吐出弁が開く
    function guardPumps(dt, inp) {
      gs = inp.sim || null;
      var P = global.PPValves || (typeof require === 'function' ? require('./plants/pipe-valves.js') : null);
      if (!gs || !P) return;
      var g = function (c, key, id, nm, low) {
        P.stepPumpGuard(gs, key, dt, { run: c.run, disch: dischOf(id), headOk: !low, cavSec: 20, deadSec: 120, name: nm, onBreak: function () { c.run = false; } });
        if (c.run && pumpBad(key)) c.run = false;
      };
      fc.cp.forEach(function (c, k) { g(c, 'cp' + (k + 1), 'cpD' + (k + 1), '復水ポンプ CP-' + (k + 1), fc.hw.level < -370); });
      if (inp.cwGuard) fc.cond.cw.forEach(function (c, k) { g(c, 'cw' + (k + 1), 'cwD' + (k + 1), '循環水ポンプ CW-' + (k + 1), false); });   // 8・9号機は engine 側で見ている
    }
    function step(dt, inp) {
      guardPumps(dt, inp);
      // inp: { steamFlowTph (タービンの排気), feedFlowTph, auxSt, bypassFlowTph (バイパスで復水器へ入る蒸気), condFrac (復水になって戻る割合), gland (false = グランド蒸気なし), cwBroken, cpBroken, vpBroken, diskBroken, tubeLeak, bypCp, bypVac, onTripCp, onTripVac, money }
      var hr = dt / 3600;
      var steamTph = inp.steamFlowTph || 0;
      var feedTph = inp.feedFlowTph || 0;
      var auxSt = inp.auxSt !== false;

      // 純水製造 (DW)
      if (fc.dw.regen > 0) {
        fc.dw.regen = Math.max(0, fc.dw.regen - dt);
        fc.dw.run = false;
        if (fc.dw.regen === 0) fc.dw.cap = 1.0;
      }
      var dwF = RF(fc.dw, 'run');
      fc.dw.flow = 120 * dwF;
      if (dwF > 0) {
        fc.dw.tank = clamp(fc.dw.tank + fc.dw.flow * hr / 2000, 0, 1);
        fc.dw.cap = clamp(fc.dw.cap - 0.04 * hr * dwF, 0, 1);
        if (fc.dw.run && fc.dw.tank >= 0.99) fc.dw.run = false;
      }
      fc.dw.cond = fc.dw.cap < 0.15 ? 0.65 : (0.07 + (1 - fc.dw.cap) * 0.12);

      // 補給ポンプ MU-1/2 (DW → CST A/B)
      var muRun = RFN(fc.mu);
      if (muRun > 0 && fc.dw.tank > 0.02) {
        var muTph = muRun * 150;
        fc.dw.tank = clamp(fc.dw.tank - muTph * hr / 2000, 0, 1);
        fc.cst[0] = clamp(fc.cst[0] + muTph * 0.5 * hr / 1500, 0, 1);
        fc.cst[1] = clamp(fc.cst[1] + muTph * 0.5 * hr / 1500, 0, 1);
      }

      // 循環水・復水器真空
      var cwOn = RFN(fc.cond.cw);
      if (inp.cwBroken && cwOn > 0) cwOn = Math.max(0, cwOn - 1);
      var cwReal = cwOn; if (inp.airOnly) cwOn = cwRated;   // airOnly: 溜まった空気だけを計算する (冷却水が減った分の圧力は号機の復水器が計算する)
      var vacTgt = 0;
      if (fc.cond.vbOpen || inp.diskBroken) {
        vacTgt = 0;
      } else if (cwOn > 0 && (fc.cond.vp && !inp.vpBroken && auxSt)) {
        var heatLoad = clamp((steamTph + (inp.bypassFlowTph || 0)) / Math.max(flowRatedTph, 1), 0, 1.3);
        var cwCap = cwOn / Math.max(cwRated, 1);
        vacTgt = clamp(97.2 - heatLoad * 2.2 / Math.max(cwCap, 0.35), 72, 97.5);
      } else if (cwOn > 0) {
        vacTgt = Math.max(0, fc.cond.vac - 22 / 60 * (cfg.airLeakKPaMin || 0.8));   // 真空ポンプ停止: 漏れ込む空気がたまり、1 分に約 0.8 kPa ずつ悪くなる
      }
      // ホットウェル水位が高すぎると細管が水に浸かり、凝縮できる面積が減って真空が下がる (1号機と同じ 2026-12-16)
      var vacGood = cwOn > 0 ? clamp(97.2 - clamp((steamTph + (inp.bypassFlowTph || 0)) / Math.max(flowRatedTph, 1), 0, 1.3) * 2.2 / Math.max(cwOn / Math.max(cwRated, 1), 0.35), 72, 97.5) : 97.2;   // 空気が溜まっていない時の真空
      // グランド蒸気が無いと、軸の隙間から空気が入り続けて真空ポンプが引き切れない (55 kPa 前後で釣り合う。推定)
      if (inp.gland === false && vacTgt > 55) vacTgt = 55;
      if (fc.hw.level > 250 && vacTgt > 0) vacTgt = Math.max(0, vacTgt - (fc.hw.level - 250) * 0.25);
      var tauVac = inp.diskBroken ? 8 : fc.cond.vbOpen ? 120 :   // 真空破壊弁から入る空気で、真空は数分かけて無くなる (推定)
        (vacTgt > fc.cond.vac ? 32 : 22);
      fc.cond.vac = clamp(relax(fc.cond.vac, vacTgt, dt, tauVac), 0, 98.5);
      if (fc.cond.vac < 65 && !inp.bypVac && typeof inp.onTripVac === 'function') {
        inp.onTripVac();
      }
      cwOn = cwReal;

      // ホットウェル水位 (-400 .. +400 mm)
      if (fc.hw.auto) {
        fc.hw.valve = clamp(0.15 + ((fc.hw.set || 0) - fc.hw.level) / 400, 0, 1);
      }
      var cstTot = fc.cst[0] + fc.cst[1];
      // cfg.hwLow: 低い時に絞る方だけ (8号機)。cfg.hwCtl: ホットウェルの水位が高い時は復水貯蔵タンクへ戻し、低い時は脱気器へ送る量を絞る (復水ポンプが空引きで止まらないように)
      var hwGuard = cfg.hwCtl || cfg.hwLow ? clamp((fc.hw.level + 330) / 60, 0, 1) : 1;
      var hwRej = 60 + (fc.hw.set || 0);   // 復水貯蔵タンクへ戻し始める水位 (水位設定より 60 mm 上)
      if (cfg.hwCtl && fc.hw.auto && fc.hw.level > hwRej && fc.cp.some(function (c) { return c.run; }) && cstTot < 1.98) {
        var rejTph = clamp((fc.hw.level - hwRej) / 150, 0, 1) * 0.35 * flowRatedTph;
        fc.hw.level -= rejTph * hr * 1.4; fc.cst[0] = clamp(fc.cst[0] + rejTph * 0.5 * hr / 1500, 0, 1); fc.cst[1] = clamp(fc.cst[1] + rejTph * 0.5 * hr / 1500, 0, 1);
      }
      var muInTph = (cstTot > 0.05) ? fc.hw.valve * 400 : 0;
      if (muInTph > 0) {
        fc.cst[0] = clamp(fc.cst[0] - muInTph * 0.5 * hr / 1500, 0, 1);
        fc.cst[1] = clamp(fc.cst[1] - muInTph * 0.5 * hr / 1500, 0, 1);
      }

      // 復水ポンプ (CP)
      var cpOn = fc.cp.reduce(function (n, c, k) { return n + RF(c, 'run') * Math.min(1, dischOf('cpD' + (k + 1)) / 0.3); }, 0);   // 吐出弁を絞った分だけ減る
      if (inp.cpBroken && cpOn > 0) cpOn = Math.max(0, cpOn - 1);
      if (fc.hw.level < -340 && cpOn > 0 && !inp.bypCp) {
        fc.cp.forEach(function (c) { c.run = false; });
        cpOn = 0;
        if (typeof inp.onTripCp === 'function') inp.onTripCp();
      }
      var cpCapTph = cpOn * (flowRatedTph / Math.max(cpRated, 1)) * 1.15;
      var daDemand = hasDA ? (fc.da.lvValve * flowRatedTph * 1.35) : feedTph;
      var hwIn = (steamTph + (inp.bypassFlowTph || 0)) * (inp.condFrac == null ? 1 : inp.condFrac) + muInTph;
      if (fc.hw.level <= -395) cpCapTph = Math.min(cpCapTph, hwIn);   // ホットウェルが空なら、入ってくる分しか送れない
      fc.cpFlowTph = cpOn > 0 ? Math.min(cpCapTph, Math.max(feedTph * 0.98, daDemand)) * hwGuard : 0;
      fc.hw.level = clamp(fc.hw.level + (hwIn - fc.cpFlowTph) * hr * 1.4, -400, 400);

      // 復水脱塩器 (Polisher A/B)
      var polInUse = 0;
      fc.pol.forEach(function (p) {
        if (p.regen > 0) {
          p.regen = Math.max(0, p.regen - dt);
          p.use = false;
          if (p.regen === 0) p.cap = 1.0;
        } else if (p.use) {
          polInUse++;
          p.cap = clamp(p.cap - (0.015 + (inp.tubeLeak ? 0.15 : 0)) * hr * (fc.cpFlowTph / Math.max(flowRatedTph, 1) + 0.1), 0, 1);
        }
      });
      var minPolCap = 1;
      fc.pol.forEach(function (p) { if (p.use) minPolCap = Math.min(minPolCap, p.cap); });
      var condTgt = (polInUse > 0 && minPolCap > 0.08) ? (0.09 + (1 - minPolCap) * 0.18) : 0.65;
      if (inp.tubeLeak) condTgt += 0.85;
      fc.secCond = clamp(relax(fc.secCond, condTgt, dt, 35), 0.05, 3.0);

      // 脱気器 (DA)
      if (hasDA) {
        if (fc.da.lvAuto) fc.da.lvValve = clamp((cfg.daFF ? feedTph / (flowRatedTph * 1.35) : 0.48) + ((fc.da.set == null ? 2.10 : fc.da.set) - fc.da.level) * 0.55, 0, 1);
        if (fc.da.stAuto) { var dps = fc.da.pset == null ? daRatedP : fc.da.pset; fc.da.stValve = clamp(0.50 + (dps - daRatedP) / (daRatedP * 1.55) + (dps - fc.da.press) * 0.9, 0, 1); }   // 2 項目: 設定を変えた分の弁開度の持ち上げ
        // 脱気器 水位 高 (2.9 m) で水位調整弁を自動で閉める。2.85 m まで下がれば戻す (1号機と同じ 2026-12-16)
        if (fc.da.level >= 2.9) fc.da._hiClose = true; else if (fc.da.level < 2.85) fc.da._hiClose = false;
        if (fc.da._hiClose) fc.da.lvValve = 0;
        fc.da.level = clamp(fc.da.level + (fc.cpFlowTph - feedTph) * hr / 350, 0, 3.2);
        var daPTgt = (steamTph > flowRatedTph * 0.05 || auxSt) ? clamp(0.12 + fc.da.stValve * (daRatedP * 1.55), 0.10, 1.0) : 0.10;
        fc.da.press = clamp(relax(fc.da.press, daPTgt, dt, 25), 0.10, 1.0);
      }

      return {
        cwOn: cwOn,
        cpOn: cpOn,
        airKPa: clamp(vacGood - fc.cond.vac - 0.3, 0, 101),   // 溜まった空気の分だけ高い復水器の圧力 (エンジンの復水器の計算に足す)
        cpCapTph: cpCapTph,   // 復水ポンプが送れる最大の量 (t/h)
        cwFrac: clamp(cwOn / Math.max(cwRated, 1), 0, 1.25),
        condPressKPa: clamp(101.325 - fc.cond.vac, 3.2, 101.3)
      };
    }

    function act(name, money, pushMsg, simT) {
      var m;
      if (name === 'dw-start') { if (fc.dw.regen > 0) return '純水樹脂 再生中'; fc.dw.run = true; return true; }
      if (name === 'dw-stop') { fc.dw.run = false; return true; }
      if (name === 'dw-regen') {
        fc.dw.run = false; fc.dw.regen = 180;
        if (money) { money.chem += 120; money.bal -= 120; }
        if (pushMsg) pushMsg('純水製造 樹脂再生開始', simT);
        return true;
      }
      if ((m = /^mu-(start|stop)-(1|2)$/.exec(name))) { if (m[1] === 'start' && fc.dw.tank < 0.05) return '純水タンクの水位が低い'; fc.mu[+m[2] - 1].run = m[1] === 'start'; return true; }
      if (name === 'hw-auto') { fc.hw.auto = true; return true; }
      if (name === 'hw-man') { fc.hw.auto = false; return true; }
      if ((m = /^cp-(start|stop)-(\d)$/.exec(name))) {
        var ci = +m[2] - 1;
        if (fc.cp[ci]) { if (m[1] === 'start' && !fc.cp[ci].run && fc.hw.level < -340 && !(gs && gs.byp && gs.byp.cp)) return 'ホットウェルの水位が低い'; if (m[1] === 'start' && pumpBad('cp' + m[2])) return '故障中 (修理要)'; fc.cp[ci].run = m[1] === 'start'; if (fc.cp[ci].run) dischOpen('cpD' + m[2]); return true; }
      }
      if ((m = /^pol-(0|1)-(use|regen)$/.exec(name))) {
        var pi = +m[1];
        if (m[2] === 'use') {
          if (fc.pol[pi].regen > 0) return '復水脱塩器 再生中';
          fc.pol[pi].use = !fc.pol[pi].use;
        } else {
          fc.pol[pi].use = false; fc.pol[pi].regen = 240;
          if (money) { money.chem += 100; money.bal -= 100; }
          if (pushMsg) pushMsg('復水脱塩器 ' + (pi ? 'B' : 'A') + ' 再生開始', simT);
        }
        return true;
      }
      if ((m = /^cw-(start|stop)-(\d)$/.exec(name))) {
        var wi = +m[2] - 1;
        if (fc.cond.cw[wi]) { if (m[1] === 'start' && pumpBad('cw' + m[2])) return '故障中 (修理要)'; fc.cond.cw[wi].run = m[1] === 'start'; if (fc.cond.cw[wi].run) dischOpen('cwD' + m[2]); return true; }
      }
      if (name === 'vp-start') { if (fc.cp.every(function (c) { return !c.run; })) return '復水ポンプが止まっている'; fc.cond.vp = true; return true; }   // 空気抽出器の冷却器に復水が要る
      if (name === 'vp-stop') { fc.cond.vp = false; return true; }
      if (name === 'vb-open') { fc.cond.vbOpen = true; return true; }
      if (name === 'vb-close') { fc.cond.vbOpen = false; return true; }
      return null;
    }

    return {
      state: fc,
      step: step,
      act: act,
      serialize: function () { return deepClone(fc); },
      restore: function (d) { if (d) Object.assign(fc, deepClone(d)); }
    };
  }

  /* ========================================================================
   * 6. 蒸気タービン共通 補機・昇速・伸び差・同期モデル
   * ======================================================================== */
  // ターニング装置: 回転数 [rpm]、回し上げの加速度 [rpm/s]、止まる時の減速度 [rpm/s]
  var TG_RPM = 4, TG_ACC = 0.1, TG_DEC = 0.07;

  function createTurbineAux(cfg) {
    cfg = cfg || {};
    var cold = !!cfg.cold;
    var hot = !!cfg.hot;
    var ratedRpm = cfg.ratedRpm || 3000;
    var gridHz = cfg.gridHz || 50.0;
    var holds = cfg.holds || (ratedRpm === 1800 ? [600, 1200, 1800] : [600, 1500, 2400, 3000]);
    var holdTmin = cfg.holdTmin || (ratedRpm === 1800 ? { 600: 0, 1200: 140, 1800: 180 } : { 600: 0, 1500: 160, 2400: 210, 3000: 260 });
    var rates = cfg.rates || (ratedRpm === 1800 ? [0, 60, 180, 360] : [0, 100, 300, 600]);
    var metalRatedC = cfg.metalRatedC || 320;
    var bearingRatedC = cfg.bearingRatedC || 68;
    var genRatedKv = cfg.genRatedKv || 22.0;

    var tb = {
      lube: !cold,
      ehc: !cold,
      drainOpen: cold || hot,
      auxSt: !cold,
      gland: !cold,
      tgear: hot,
      rolling: !cold && !hot,
      rpm: cold ? 0 : (hot ? 4 : ratedRpm),
      rpmRef: cold || hot ? 0 : ratedRpm,
      hold: cold || hot ? holds[0] : ratedRpm,
      rate: 2,
      brk: !cold && !hot,
      avrOn: !cold && !hot,
      phase: 0,
      genHz: cold || hot ? 0 : gridHz,
      genKv: cold || hot ? 0 : genRatedKv,
      h2PressMPa: 0.40,
      vib: cold ? 0 : (hot ? 0.6 : 1.4),
      dexp: cold ? 0 : (hot ? 0.1 : 0.5),
      bearingT: cold ? 28 : (hot ? 38 : bearingRatedC),
      metalT: cold ? 42 : (hot ? 165 : metalRatedC),
      bowed: 0
    };

    function step(dt, inp) {
      // inp: { tripped, steamTempC, steamPressMPa, minSteamP, loadFrac, vac, bypLube, onTrip, onFault }
      var tripped = !!inp.tripped;
      if (tripped) { tb.rolling = false; tb.brk = false; }
      if (!tb.lube && tb.rpm > 120 && !inp.bypLube) {
        if (typeof inp.onTrip === 'function') inp.onTrip('潤滑油喪失トリップ');
        tb.rolling = false; tb.brk = false;
      }
      if (!tb.lube && tb.rpm > 300) {
        tb.bearingT = clamp(tb.bearingT + dt * 1.4, 20, 150);
        if (tb.bearingT > 115 && typeof inp.onFault === 'function') inp.onFault('brg', '潤滑油喪失による軸受焼損');
      }

      if (tb.rolling && !tripped) {
        var target = tb.brk ? ratedRpm : tb.hold;
        tb.rpmRef = target;
        var ramp = (rates[tb.rate] || rates[2]) / 60;
        if (tb.rpm < target) tb.rpm = Math.min(target, tb.rpm + ramp * dt);
        else if (tb.rpm > target) tb.rpm = Math.max(target, tb.rpm - ramp * 1.5 * dt);
        tb.tgear = false;
      } else if (tb.tgear && tb.lube) {
        // ターニング: リフト油で浮かせた重い軸を小さなモータでゆっくり回し上げる (0→4 rpm に約 40 秒)
        if (tb.rpm < TG_RPM) tb.rpm = Math.min(TG_RPM, tb.rpm + TG_ACC * dt);
        else tb.rpm = relax(tb.rpm, TG_RPM, dt, 5);
        tb.bowed = Math.max(0, tb.bowed - dt * 0.004);
      } else {
        // 低速域 (ターニング回転数付近) は軸受の摩擦だけで止まるので、4 rpm から止まるまで約 1 分かかる
        tb.rpm = Math.max(0, tb.rpm - (tb.rpm > 200 ? 18 : (tb.rpm > 30 ? 6 : TG_DEC)) * dt);
        if (tb.rpm < 1 && tb.metalT > 120) tb.bowed = clamp(tb.bowed + dt * 0.0008, 0, 1);
      }

      // 車室温度・伸び差・振動・軸受温度
      var stT = inp.steamTempC || (tb.rolling ? metalRatedC : 40);
      var metTgt = tb.rolling ? (stT * 0.94) : (tb.gland ? Math.max(85, tb.metalT * 0.999) : 38);
      var oldMet = tb.metalT;
      tb.metalT = clamp(relax(tb.metalT, metTgt, dt, tb.rolling ? 220 : 1200), 25, 620);
      var dMetRate = (tb.metalT - oldMet) / Math.max(dt, 1e-3);
      var dexpTgt = clamp(0.45 * (tb.rpm / ratedRpm) + dMetRate * 3.5, -3.8, 3.8);
      tb.dexp = clamp(relax(tb.dexp, dexpTgt, dt, 18), -4.0, 4.0);

      var spdF = tb.rpm / ratedRpm;
      var critBoost = (Math.abs(spdF - 0.55) < 0.07) ? 1.8 : 0;
      var vibTgt = tb.rpm < 10 ? 0.1 : clamp(0.6 + spdF * 0.9 + critBoost + tb.bowed * 4.2 + (inp.extraVib || 0), 0.1, 10.0);
      tb.vib = clamp(relax(tb.vib, vibTgt, dt, 6), 0, 10);
      if (tb.lube) {
        var brgTgt = 32 + spdF * (bearingRatedC - 32) + (inp.loadFrac || 0) * 6;
        tb.bearingT = clamp(relax(tb.bearingT, brgTgt, dt, 45), 24, 130);
      }

      // 保護: 振動・伸び差・軸受温度が限界を超えると止め弁を閉じる。伸び差の限界は号機ごと (dexpTrip。冷えた軸に熱い蒸気を入れる号機は付けない)。制御油 (EHC) の圧力が無くなると止め弁・加減弁は自分で閉じる
      if (!tripped && typeof inp.onTrip === 'function') {
        var why = tb.rpm > 300 && (tb.vib > 7.1 ? '振動 高' : inp.dexpTrip && Math.abs(tb.dexp) > inp.dexpTrip ? '伸び差 大' : tb.bearingT > 110 && !inp.bypLube ? '軸受温度 高' : '');
        if (!why && inp.ehcTrip && !tb.ehc && (tb.rolling || tb.brk)) why = 'EHC 制御油圧 なし';
        if (why) { tb.rolling = false; tb.brk = false; inp.onTrip('タービントリップ: ' + why); }
      }

      // 発電機周波数・電圧・同期位相
      tb.genHz = spdF * gridHz;
      tb.genKv = tb.avrOn ? clamp(spdF * genRatedKv, 0, genRatedKv * 1.1) : 0;
      if (tb.brk) {
        tb.phase = 0;
      } else if (tb.rpm > ratedRpm * 0.5) {
        var slipHz = tb.genHz - gridHz;
        // 目標1800/3000近傍では自然なわずかなスリップ(+0.08Hz相当)で同期検定器がゆっくり回る。差が縮むにつれて滑らかに移る(境目で針の向き・速さが飛ばない。2026-12-28)
        var effSlip = slipHz + 0.08 * Math.exp(-Math.pow(slipHz / 0.04, 2)); tb.slipHz = effSlip;
        tb.phase = ((tb.phase + effSlip * 360 * dt + 180) % 360 + 360) % 360 - 180;
      } else {
        tb.phase = 0; tb.slipHz = -gridHz;
      }
      if (tb.brk) tb.slipHz = 0;
    }

    function act(name, ctx) {
      // ctx: { canReset, minSteamOk, vac, bypHold, bypSync, onReset, onTrip, onBrkClose, onBrkOpen, onAsyncDamage, pushMsg, simT }
      var m;
      if (name === 'lube-start') { tb.lube = true; return true; }
      if (name === 'lube-stop') { tb.lube = false; return true; }
      if (name === 'ehc-start') { tb.ehc = true; return true; }
      if (name === 'ehc-stop') { tb.ehc = false; return true; }
      if (name === 'tdrain-open') { tb.drainOpen = true; return true; }
      if (name === 'tdrain-close') { tb.drainOpen = false; return true; }
      if (name === 'auxst-open') { tb.auxSt = true; return true; }
      if (name === 'auxst-close') { tb.auxSt = false; return true; }
      if (name === 'gland-start') { if (!tb.auxSt) return '補助蒸気 開 が必要'; if (!tb.tgear && tb.rpm < 30) return 'ターニングが止まっている'; tb.gland = true; return true; }   // 止まった軸にグランド蒸気を当てると軸が曲がる (1号機と同じ 2026-12-16)
      if (name === 'gland-stop') { tb.gland = false; return true; }
      if (name === 'tgear-on') {
        if (tb.rpm > 20) return '回転中はターニング投入不可';
        if (!tb.lube) return '潤滑油が必要';
        tb.tgear = true; return true;
      }
      if (name === 'tgear-off') { tb.tgear = false; return true; }
      if ((m = /^hold-(\d+)$/.exec(name))) {
        var hRpm = +m[1];
        if (holds.indexOf(hRpm) < 0) return null;
        if (tb.brk && !ctx.stFree && hRpm !== ratedRpm) return '並列中';   // 系統につながっている間は、保持回転数は定格から動かない
        if (hRpm > tb.hold && !ctx.bypHold) {
          var tMin = holdTmin[hRpm] || 0;
          if (tb.metalT < tMin) return '車室暖機未完 (' + tMin + '℃以上必要)';
          if (Math.abs(tb.dexp) > 2.0) return '伸び差過大 (|Δ| <= 2.0mm 必要)';
        }
        tb.hold = hRpm; return true;
      }
      if ((m = /^rate-(1|2|3)$/.exec(name))) { tb.rate = +m[1]; return true; }
      if (name === 'tg-reset') {
        if (ctx.canReset === false) return ctx.resetBlockMsg || '保護トリップ中';
        if (!ctx.bypHold) {
          if (!tb.lube || !tb.ehc) return '潤滑油・EHC制御油 運転が必要';
          if ((ctx.vac || 0) < 70) return '復水器真空 >= 70 kPa 必要';
          if (!tb.gland) return 'グランド蒸気が入っていない';
          if (ctx.minSteamOk === false) return ctx.steamMsg || '主蒸気圧力不足';
        }
        tb.rolling = true;
        if (typeof ctx.onReset === 'function') ctx.onReset();
        if (ctx.pushMsg) ctx.pushMsg('タービン復帰・昇速開始 (保持 ' + tb.hold + ' rpm)', ctx.simT);
        return true;
      }
      if (name === 'tg-trip') {
        tb.rolling = false; tb.brk = false;
        if (typeof ctx.onTrip === 'function') ctx.onTrip();
        return true;
      }
      if (name === 'avr-on') { tb.avrOn = true; return true; }
      if (name === 'avr-off') { if (tb.brk) return '並列中は励磁切不可'; tb.avrOn = false; return true; }
      if (name === 'brk-close') {
        if (tb.brk) return true;
        if (!tb.rolling) return 'タービン未昇速';
        if (!tb.avrOn) return '励磁 AVR 入 が必要';
        if (!ctx.bypSync) {
          if (Math.abs(tb.rpm - ratedRpm) > ratedRpm * 0.015) return '回転数が定格 ' + ratedRpm + ' rpm に未達';
          if (Math.abs(tb.phase) > 15) return '同期位相ずれ過大 (±15° 以内で投入)';
        } else if (Math.abs(tb.phase) > 25 || Math.abs(tb.rpm - ratedRpm) > ratedRpm * 0.045) {
          tb.rolling = false; tb.brk = false;
          if (typeof ctx.onAsyncDamage === 'function') ctx.onAsyncDamage();
          return '非同期投入: 発電機損傷トリップ';
        }
        tb.brk = true; tb.phase = 0;
        if (typeof ctx.onBrkClose === 'function') ctx.onBrkClose();
        if (ctx.pushMsg) ctx.pushMsg('発電機 同期並列完了', ctx.simT);
        return true;
      }
      if (name === 'brk-open') {
        if (!tb.brk) return true;
        tb.brk = false;
        if (typeof ctx.onBrkOpen === 'function') ctx.onBrkOpen();
        return true;
      }
      return null;
    }

    return {
      state: tb,
      holds: holds,
      holdTmin: holdTmin,
      rates: rates,
      step: step,
      act: act,
      serialize: function () { return deepClone(tb); },
      restore: function (d) { if (d) Object.assign(tb, deepClone(d)); }
    };
  }

  /* ========================================================================
   * 7. コアエンジン シリアライズ補助 (配列・ネスト構造の安全な保存/復元)
   * ======================================================================== */
  // 保存の中身を、読み込む前に確かめる。今の状態 (ref) と同じ名前の項目の型が違う・数が有限でない・同じ項目がほとんど無い物は読まない
  function checkSave(snap, ref) {
    try { if (typeof snap === 'string') snap = JSON.parse(snap); if (typeof ref === 'string') ref = JSON.parse(ref); } catch (e) { return false; }
    var isO = function (x) { return !!x && typeof x === 'object'; };
    if (!isO(snap) || !isO(ref) || (snap.plant && ref.plant && snap.plant !== ref.plant)) return false;
    // 量の名前 (温度・圧力・水位・回転数・出力・流量) と数の並びは、正しい保存では空にならない。NaN は保存すると null になる
    var QTY = /^(n|t|rpm|vacuum|vac|elec)$|(Temp|Press|Pressure|Level|Frac|Rpm|C|MPa|MW|KgS|Tph)$/;
    function bad(a, b, k, arr) {
      if (typeof a === 'number' && !(Math.abs(a) < 1e200)) return true;
      if (a === null && typeof b === 'number' && (arr || QTY.test(k || ''))) return true;
      if (a == null || b == null) return false;
      if (isO(a) || isO(b)) {
        if (!isO(a) || !isO(b) || Array.isArray(a) !== Array.isArray(b)) return true;
        return Object.keys(a).some(function (k) { return bad(a[k], Object.prototype.hasOwnProperty.call(b, k) ? b[k] : null, k, Array.isArray(a)); });
      }
      var n = function (x) { return typeof x === 'number' || typeof x === 'boolean'; };
      return (n(a) && typeof b === 'string') || (n(b) && typeof a === 'string');
    }
    var ks = Object.keys(ref), hit = ks.filter(function (k) { return Object.prototype.hasOwnProperty.call(snap, k); }).length;
    return hit >= ks.length * 0.8 && !bad(snap, ref);
  }

  function captureSimProps(sim, excludeKeys) {
    var ex = {};
    (excludeKeys || []).forEach(function (k) { ex[k] = true; });
    var out = {};
    Object.keys(sim).forEach(function (k) {
      if (ex[k]) return;
      var v = sim[k];
      if (typeof v === 'function') return;
      if (v === null || typeof v !== 'object') { out[k] = v; }
      else {
        try { out[k] = deepClone(v); } catch (e) {}
      }
    });
    return out;
  }

  // 読み込む前に、保存の時にまだ無かった途中の項目 (保護で下げている途中の印など) を消す。残すと、読み込んだ後も前の運転の保護が続く。
  // 作った時から必ずある項目 (前の版の保存に無い物) と、外から付けた入れ物は消さない
  function dropLate(sim, saved, keep) {
    var own = Object.prototype.hasOwnProperty, F;
    try { F = new sim.constructor(sim.ic); } catch (e) { return; }
    Object.keys(sim).forEach(function (k) {
      var v = sim[k], o = v !== null && typeof v === 'object';
      if (own.call(saved, k) || own.call(F, k) || typeof v === 'function' || (keep && keep[k]) || (o && k[0] !== '_')) return;
      delete sim[k];
    });
  }

  function restoreSimProps(sim, snap, excludeKeys) {
    if (!snap) return;
    var ex = {};
    (excludeKeys || []).forEach(function (k) { ex[k] = true; });
    dropLate(sim, snap, ex);
    Object.keys(snap).forEach(function (k) {
      if (ex[k]) return;
      var v = snap[k];
      if (v === null || typeof v !== 'object') sim[k] = v;
      else sim[k] = deepClone(v);
    });
  }

  /* 4〜6号機の補機 (盤の状態 M と 復水・給水 fc) を、js/mp-plant.js が送る・そろえるための入れ物。
   * 計算 (step) はここを通して進めるので、ゲストの間は mp-plant.js が止める。
   * 受け取った値は、自分に元からある名前で、型と個数が同じ物だけを入れる */
  function mpAux(M, fc, stepFn, sync) {   // sync: 受け取った値を入れる前に、初期条件の選び直しを済ませる(後から初めの状態に戻さない)
    function merge(to, from) {
      if (!from || typeof from !== 'object' || Array.isArray(to) !== Array.isArray(from) || (Array.isArray(to) && to.length !== from.length)) return;
      Object.keys(to).forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(from, k)) return;
        var a = to[k], b = from[k];
        if (a && typeof a === 'object') merge(a, b);
        else if (typeof a === typeof b && (typeof b !== 'number' || isFinite(b))) to[k] = b;
      });
    }
    function Aux() {}
    Aux.prototype = {
      step: function (dt) { stepFn(dt); }, getState: function () { return M; },
      serialize: function () { return JSON.stringify({ bop: { M: M, fc: fc.state } }); },
      restore: function (j) { var d = JSON.parse(j).bop || {}; sync(); merge(M, d.M); merge(fc.state, d.fc); }
    };
    return new Aux();
  }

  var api = {
    clamp: clamp,
    relax: relax,
    deepClone: deepClone,
    rngNext: rngNext,
    createMaint: createMaint,
    createMoney: createMoney,
    createHistory: createHistory,
    createBypass: createBypass,
    createFeedCond: createFeedCond,
    createTurbineAux: createTurbineAux,
    mpAux: mpAux,
    edgStep: edgStep, edgAct: edgAct, captureSimProps: captureSimProps, checkSave: checkSave, dropLate: dropLate,
    restoreSimProps: restoreSimProps
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPBopCommon = api;
})(typeof window !== 'undefined' ? window : globalThis);
