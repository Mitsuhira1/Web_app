/* 3号機(BWR-5)の配管操作の盤(系統盤の区画)。js/plant-pipe.js が描いて動かす。2026-12-09。
 * 弁の構成は GE BWR/5 にならう(US NRC GE BWR/4 Technology Manual 2.5 主蒸気・2.6 復水給水・2.4 再循環・2.7 RCIC、ATOMICA 02-04-01-01)。
 *   主蒸気: 4 系列 × 内側・外側の主蒸気隔離弁(格納容器の内と外。閉 4 秒・開 30 秒)、逃し安全弁(SRV。手で開けると圧力抑制室へ逃がす)。
 *   給水: 給水ポンプ 3 台(各 50%)の吸込弁・吐出弁、給水弁(調節計)、A・B 系の出口弁。
 *   再循環: 2 ループの吸込弁・吐出弁(全開 ⇔ 全閉 60 秒)。速度は主操作盤の設定器。
 *   RCIC: 蒸気入口弁(開けるとタービン動のポンプが回る)と注入弁。水位低 L2 で自動で開く。弁の計算は js/plants/engine-bwr.js。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, Y = [110, 230, 350, 470];
  var EN = {
    "主蒸気": "MAIN STEAM", "給水": "FEEDWATER", "再循環": "RECIRCULATION", "原子炉圧力容器": "RPV", "格納容器": "CONTAINMENT",
    "内側": "INBOARD", "外側": "OUTBOARD", "圧力抑制室": "SUPPRESSION POOL", "逃し安全弁": "SRV", "タービンへ": "TO TURBINE", "バイパス弁": "BYPASS V",
    "復水器": "CONDENSER", "主塞止弁": "MAIN STOP V", "原子炉圧力": "RX PRESS", "バイパス": "BYPASS", "復水から": "FROM CONDENSATE",
    "吸込弁": "SUCTION V", "吐出弁": "DISCH V", "高圧給水加熱器": "HP FW HEATER", "給水弁": "FEED V", "出口弁": "OUTLET V", "原子炉水位": "RX LEVEL",
    "再循環ポンプ": "RECIRC PUMP", "ジェットポンプ": "JET PUMPS", "炉心流量": "CORE FLOW", "ループ A": "LOOP A", "ループ B": "LOOP B", "熱出力": "THERMAL",
    "蒸気入口弁": "STEAM ADMIT V", "注入弁": "INJECTION V", "復水貯蔵タンク": "COND STORAGE", "RCIC 流量": "RCIC FLOW", "タービン": "TURBINE",
    "排気": "EXHAUST", "主蒸気から": "FROM MAIN STEAM", "計器": "INSTRUMENTS"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function rpv(m, x, y, w, h) { m.box(x, y, w, h, null, 2.5); m.tag("RPV", x + w / 2, y + 10, "eq ca"); m.tag("原子炉圧力容器", x + w / 2, y + h + 6, "ca"); }
  function cvWall(m, x, y0, y1) { m.raw('<path d="M' + x + " " + y0 + " V" + y1 + '" stroke="' + m.INK + '" stroke-width="1.5" stroke-dasharray="7 5"/>'); }
  // ---------- 主蒸気 ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    rpv(m, 30, 70, 90, 440); dig("rp", "MPa", 36, 300, 78, 3, 2);
    cvWall(m, 330, 40, 600); tag("格納容器", 338, 44);
    Y.forEach(function (y, k) {
      p([[120, y], [640, y]], C.steam, 7, false, [[0, 0.55]]);
      m.valve("msivI" + (k + 1), 270, y, "h"); tag("内側", 270, y - 30, "ca");
      m.valve("msivO" + (k + 1), 390, y, "h"); tag("外側", 390, y - 30, "ca");
      p([[190, y], [190, y + 42]], C.steam, 4); m.valve("srv" + (k + 1), 190, y + 24, "v"); tag("SRV-" + (k + 1), 204, y + 16);
      dig("sf" + k, "t/h", 440, y + 9, 84, 4);
    });
    p([[190, 512], [190, 560]], C.steam, 4); p([[190, 152], [160, 152], [160, 560]], C.steam, 4);
    [272, 392].forEach(function (yy) { p([[190, yy], [160, yy]], C.steam, 4); });
    m.box(130, 560, 160, 50, null, 2); tag("圧力抑制室", 210, 570, "eq ca");
    p([[640, 110], [640, 470]], C.steam, 9);
    p([[640, 290], [780, 290], [780, 250]], C.steam, 8, false, [[0, 0.3]]);
    m.valve("tsv", 700, 290, "h", true); tag("主塞止弁", 700, 254, "ca");
    m.box(720, 170, 180, 80, m.TURB, 2.5); tag("タービン", 810, 180, "eq ca"); dig("tf", "t/h", 768, 210, 90, 4);
    p([[640, 470], [640, 570], [720, 570]], C.steam, 6, false, [[1, 0.4]]);
    m.valve("bpv", 680, 570, "h", true); tag("バイパス弁", 680, 534, "ca");
    m.box(720, 540, 180, 64, null, 2.5); tag("復水器", 810, 548, "eq ca"); dig("bf", "t/h", 768, 572, 84, 4);
  }
  // ---------- 給水 ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, PY = [150, 300, 450];
    p([[30, 300], [100, 300]], C.cond, 7, false, [[0, 0.4]]); m.arrow(22, 300, "r", C.cond); tag("復水から", 20, 312);
    p([[100, 150], [100, 450]], C.feed, 7);
    PY.forEach(function (y, k) {
      p([[100, y], [420, y]], C.feed, 6, false, [[0, 0.3]]);
      m.valve("fwpS" + (k + 1), 160, y, "h"); tag("吸込弁", 160, y - 30, "ca");
      m.pump(235, y, 14, "r"); tag("FWP-" + "ABC"[k], 222, y + 20); m.lamp("fwp" + k, 268, y + 20);
      m.check(290, y, "r"); m.valve("fwpD" + (k + 1), 350, y, "h"); tag("吐出弁", 350, y - 30, "ca");
      dig("fp" + k, "t/h", 160, y + 44, 84, 4);
    });
    p([[420, 150], [420, 450]], C.feed, 8);
    p([[420, 300], [640, 300]], C.feed, 8, false, [[0, 0.45]]);
    m.box(450, 276, 80, 48, null, 2); tag("高圧給水加熱器", 490, 330, "ca");
    m.valve("fcv", 590, 300, "h", true); tag("給水弁", 590, 256, "ca");
    p([[640, 200], [640, 400]], C.feed, 8);
    [200, 400].forEach(function (y, k) {
      p([[640, y], [820, y]], C.feed, 7, false, [[0, 0.6]]);
      m.valve("fwL" + (k + 1), 720, y, "h"); tag("出口弁", 720, y - 30, "ca"); tag(k ? "B 系" : "A 系", 660, y + 12);
      dig("fl" + k, "t/h", 690, y + 20, 84, 4);
    });
    rpv(m, 820, 100, 90, 400); dig("lv", "mm", 826, 290, 78, 5);
    tag("給水", 450, 400); dig("fwt", "t/h", 450, 416, 90, 4);
  }
  // ---------- 再循環 ----------
  function pRecirc(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    rpv(m, 400, 60, 140, 470); tag("ジェットポンプ", 470, 450, "ca");
    [0, 1].forEach(function (k) {
      var s = k ? 1 : -1, xo = k ? 540 : 400, xp = k ? 760 : 180;
      p([[xo, 470], [xp, 470], [xp, 190], [xo, 190]], C.cool, 8, false, [[0, 0.5], [1, 0.5], [2, 0.5]]);
      m.valve("rcS" + (k + 1), xp, 400, "v"); tag("吸込弁", xp + 16 * s + (k ? 0 : -60), 392);
      m.pump(xp, 330, 15, "u"); tag("RRP-" + (k ? "B" : "A"), xp + (k ? 22 : -78), 316); m.lamp("rrp" + k, xp + (k ? 22 : -52), 334);
      m.check(xp, 285, "u"); m.valve("rcD" + (k + 1), xp, 240, "v"); tag("吐出弁", xp + (k ? 16 : -62), 232);
      tag(k ? "ループ B" : "ループ A", xp + (k ? -30 : -30), 160);
      dig("lf" + k, "t/h", k ? 600 : 230, 330, 96, 5);
    });
    dig("cf", "t/h", 412, 290, 116, 5); tag("炉心流量", 470, 272, "ca");
  }
  // ---------- RCIC ----------
  function pRcic(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    rpv(m, 40, 70, 110, 440); dig("lv", "mm", 50, 290, 90, 5); dig("rp", "MPa", 50, 330, 90, 3, 2);
    p([[150, 120], [520, 120], [520, 230]], C.steam, 6, false, [[0, 0.5]]); tag("主蒸気から", 160, 96);
    m.valve("rcicSt", 380, 120, "h"); tag("蒸気入口弁", 380, 84, "ca");
    m.box(470, 230, 100, 60, m.TURB, 2.5); tag("タービン", 520, 240, "eq ca");
    p([[570, 260], [700, 260], [700, 560]], C.steam, 5, false, [[1, 0.5]]); tag("排気", 708, 400);
    m.box(600, 560, 200, 50, null, 2); tag("圧力抑制室", 700, 570, "eq ca");
    m.box(780, 300, 110, 90, null, 2.5); tag("復水貯蔵タンク", 835, 308, "eq ca"); tag("CST", 835, 332, "ca");
    p([[780, 360], [560, 360], [560, 420]], C.cond, 6, false, [[0, 0.5]]);
    p([[560, 420], [150, 420]], C.feed, 6, false, [[0, 0.5]]);
    m.pump(520, 420, 15, "l"); m.raw('<path d="M520 290 V405" stroke="' + m.INK + '" stroke-width="3"/>');
    tag("RCIC", 500, 446); m.lamp("rcic", 540, 446);
    m.valve("rcicInj", 330, 420, "h"); tag("注入弁", 330, 384, "ca");
    dig("rf", "t/h", 220, 440, 84, 4);
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  var DT = function (max, major) { return { max: max, major: major, minor: 5, div: max >= 4000 ? 1000 : 1, unit: "t/h" }; };
  window.PPPipeDef = {
    W: 940, H: 644, digCls: "win num",
    legend: [["steam", "蒸気"], ["feed", "給水"], ["cond", "復水"], ["cool", "冷却材"]],
    pages: [
      { name: "主蒸気", plate: "61-21", grp: "T", build: pSteam, ma: [],
        dials: [["tf", "主蒸気", DT(8000, 2000), "t/h", 4], ["bf", "バイパス", DT(4000, 1000), "t/h", 4], ["rl", "逃し安全弁", DT(4000, 1000), "t/h", 4],
          ["rp", "原子炉圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2]] },
      { name: "給水", plate: "62-21", grp: "T", build: pFeed, ma: ["fw"],
        dials: [["fwt", "給水", DT(8000, 2000), "t/h", 4], ["fp0", "FWP-A", DT(5000, 1000), "t/h", 4], ["fp1", "FWP-B", DT(5000, 1000), "t/h", 4],
          ["lv", "原子炉水位", { min: -2000, max: 2000, major: 1000, minor: 5, div: 1, unit: "mm" }, "mm", 5]] },
      { name: "再循環", plate: "63-21", grp: "R", build: pRecirc, ma: [], dialTitle: "計器",
        dials: [["cf", "炉心流量", { max: 60000, major: 10000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5], ["th", "熱出力", { max: 120, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["lf0", "ループ A", { max: 15000, major: 5000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5], ["lf1", "ループ B", { max: 15000, major: 5000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5]] },
      { name: "RCIC", plate: "64-21", grp: "R", build: pRcic, ma: [], dialTitle: "計器",
        dials: [["rf", "RCIC 流量", { max: 200, major: 50, minor: 5, div: 1, unit: "t/h" }, "t/h", 4], ["lv", "原子炉水位", { min: -2000, max: 2000, major: 1000, minor: 5, div: 1, unit: "mm" }, "mm", 5],
          ["rp", "原子炉圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2]] }
    ],
    values: function (st, sim, n) {
      var D = {}, S = {}, V = {}, dial = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k;
      var fl = function (x, rel, key) { return x > 0.5 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      var T = function (kgs) { return Math.max(0, kgs * 3.6); };
      // 主蒸気: タービン = 全蒸気 − バイパス − 逃し − RCIC の分(RCIC の蒸気は小さいので含めない)
      var bf = T(st.bypassKgS || 0), rl = T(st.reliefKgS || 0), tot = T(st.steamFlowKgS || 0), tf = Math.max(0, tot - bf - rl);
      var lsum = 0; for (k = 1; k <= 4; k++) lsum += F("msivI" + k) * F("msivO" + k);
      for (k = 0; k < 4; k++) {
        var lf = lsum > 0 ? (tf + bf) * F("msivI" + (k + 1)) * F("msivO" + (k + 1)) / lsum : 0;
        D["sf" + k] = f0(cl(fl(lf, 0.006, "sf" + k), 0, 9999)); V["msivI" + (k + 1)] = v("msivI" + (k + 1)); V["msivO" + (k + 1)] = v("msivO" + (k + 1));
        var sp = v("srv" + (k + 1)); V["srv" + (k + 1)] = st.pressureMPa > 7.9 ? { pos: 1 } : sp;   // 圧力が吹出の設定を越えると、どの弁も開く
      }
      dial.tf = fl(tf, 0.005, "tf"); dial.bf = fl(bf, 0.01, "bf"); dial.rl = fl(rl, 0.01, "rl"); dial.rp = Math.max(0, st.pressureMPa + n("rp", 0.004, 3));
      D.tf = f0(cl(dial.tf, 0, 9999)); D.bf = f0(cl(dial.bf, 0, 9999)); D.rp = dial.rp.toFixed(2);
      V.tsv = { pos: st.turbineTripped ? 0 : 1 }; V.bpv = { pos: cl((st.bypassKgS || 0) * 3.6 / 2500, 0, 1) };
      // 給水
      var rf = T(st.rcicKgS || 0), fwt = T(st.feedFlowKgS || 0), mfw = Math.max(0, fwt - rf), e = [], es = 0;
      for (k = 0; k < 3; k++) { e[k] = F("fwpS" + (k + 1)) * F("fwpD" + (k + 1)); es += e[k]; V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1)); S["fwp" + k] = { on: mfw > 1 }; }
      for (k = 0; k < 3; k++) { dial["fp" + k] = fl(es > 0 ? mfw * e[k] / es : 0, 0.008, "fp" + k); D["fp" + k] = f0(cl(dial["fp" + k], 0, 9999)); }
      var ls = F("fwL1") + F("fwL2");
      for (k = 0; k < 2; k++) { V["fwL" + (k + 1)] = v("fwL" + (k + 1)); D["fl" + k] = f0(cl(fl(ls > 0 ? mfw * F("fwL" + (k + 1)) / ls : 0, 0.008, "fl" + k), 0, 9999)); }
      dial.fwt = fl(fwt, 0.006, "fwt"); D.fwt = f0(cl(dial.fwt, 0, 9999)); V.fcv = { pos: cl(st.feedFlowFrac / 1.15, 0, 1) };
      dial.lv = cl(st.waterLevelM * 1000 + n("lv", 6, 4), -2000, 2000); D.lv = f0(dial.lv);
      // 再循環
      var lsp = st.recircLoopSpeed || [1, 1], lvv = st.loopV || [1, 1], w0 = lsp[0] * lvv[0], w1 = lsp[1] * lvv[1], cf = T(st.coreFlowKgS || 0), jet = cf * 0.33;   // ループの流れは炉心流量の約 1/3(残りはジェットポンプが吸い込む)
      dial.cf = fl(cf, 0.004, "cf"); D.cf = f0(cl(dial.cf, 0, 99999)); dial.th = Math.max(0, st.thermalFrac * 100 + n("th", 0.15, 3));
      dial.lf0 = fl(w0 + w1 > 0 ? jet * w0 / (w0 + w1) : 0, 0.006, "lf0"); dial.lf1 = fl(w0 + w1 > 0 ? jet * w1 / (w0 + w1) : 0, 0.006, "lf1");
      D.lf0 = f0(cl(dial.lf0, 0, 99999)); D.lf1 = f0(cl(dial.lf1, 0, 99999));
      var lt = st.recircLoopTripped || [false, false];
      for (k = 0; k < 2; k++) { V["rcS" + (k + 1)] = v("rcS" + (k + 1)); V["rcD" + (k + 1)] = v("rcD" + (k + 1)); S["rrp" + k] = { on: !lt[k] && !st.pumpTripped && lsp[k] > 0.02 }; }
      // RCIC
      V.rcicSt = v("rcicSt"); V.rcicInj = v("rcicInj"); S.rcic = { on: !!st.rcicRun, blink: sim.pvGo("rcicSt") != null };
      dial.rf = fl(rf, 0.01, "rf"); D.rf = f0(cl(dial.rf, 0, 9999));
      return { d: D, s: S, v: V, dial: dial };
    }
  };
})();
