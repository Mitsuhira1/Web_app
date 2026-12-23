/* 2号機(PWR 412型)の配管操作の盤(系統盤の区画)。js/plant-pipe.js が描いて動かす。2026-12-09。
 * 弁の構成は Westinghouse 4 ループ型にならう(US NRC Westinghouse Technology Manual 3.2 一次冷却材系・7.1 主蒸気・7.2 復水給水・5.8 補助給水、
 * ATOMICA 02-04-01-02)。弁の計算は js/plants/engine-pwr.js(pipe-valves.js)。
 *   主蒸気: SG ごとの主蒸気隔離弁(MSIV、閉 5 秒・開 40 秒)と主蒸気逃がし弁(ARV、調節計)。タービン・復水器ダンプは MSIV の下流。
 *   主給水: 主給水ポンプ 2 台(各 55%)の吸込弁・吐出弁、給水調節弁(調節計)、SG ごとの主給水隔離弁。
 *   補助給水: 電動 2 台・タービン動 1 台(蒸気入口弁)、SG ごとの出口弁。
 *   加圧器・CVCS: 加圧器逃がし弁(PORV ×2、16.1 MPa で自動で開く)とその元弁、抽出・充てんの隔離弁、スプレイ弁(自動)。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, Y = [95, 225, 355, 485];
  var EN = {
    "主蒸気": "MAIN STEAM", "主給水": "MAIN FEED", "補助給水": "AUX FEED", "加圧器・CVCS": "PRESSURIZER / CVCS",
    "大気へ": "TO ATM", "タービンへ": "TO TURBINE", "復水器": "CONDENSER", "ダンプ弁": "DUMP V", "ガバナ弁": "GOV V", "高圧タービン": "HP TURBINE",
    "SG 圧力": "SG PRESS", "逃がし弁": "RELIEF V", "ダンプ": "DUMP", "脱気器": "DEAERATOR", "給水調節弁": "FEED REG V", "高圧加熱器": "HP HEATER",
    "給水": "FEED", "主給水隔離弁": "FEED ISOL V", "吸込弁": "SUCTION V", "吐出弁": "DISCH V", "復水タンク": "COND STORAGE", "蒸気入口弁": "STEAM ADMIT V",
    "主蒸気から": "FROM MAIN STEAM", "出口弁": "OUTLET V", "SG 水位": "SG LEVEL", "加圧器": "PRESSURIZER", "逃がしタンク": "RELIEF TANK",
    "元弁": "BLOCK V", "計器": "INSTRUMENTS", "スプレイ弁": "SPRAY V", "一次冷却材 低温側": "RCS COLD LEG", "一次冷却材 高温側": "RCS HOT LEG", "抽出": "LETDOWN",
    "充てん": "CHARGING", "体積制御タンク": "VCT", "充てんポンプ": "CHARGING PUMP", "補給": "MAKEUP", "一次圧力": "RCS PRESS", "加圧器水位": "PZR LEVEL",
    "ホウ素": "BORON", "平均温度": "T AVG", "再生熱交換器": "REGEN HX", "隔離弁": "ISOL V", "タービン動": "TURBINE-DRIVEN", "電動": "MOTOR"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  function sg(m, x, y, k) { m.box(x, y - 32, 74, 64, null, 2.5); m.tag("SG-" + k, x + 37, y - 24, "eq ca"); }
  // ---------- 主蒸気 ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    tag("SG 圧力 MPa", 30, 14);
    Y.forEach(function (y, k) {
      sg(m, 30, y, k + 1); dig("sgp" + k, "", 36, y - 2, 62, 3, 2);
      p([[104, y], [600, y]], C.steam, 7, false, [[0, 0.62]]);
      p([[150, y], [150, y - 40], [286, y - 40]], C.steam, 5); m.arrow(294, y - 40, "r", C.steam);
      m.valve("arvB" + (k + 1), 190, y - 40, "h"); tag("元弁", 190, y - 70, "ca"); m.valve("arv" + (k + 1), 246, y - 40, "h", true); tag("ARV-" + (k + 1), 246, y - 78, "ca"); if (k === 0) tag("大気へ", 308, y - 48);
      m.valve("msiv" + (k + 1), 380, y, "h"); tag("MSIV-" + (k + 1), 380, y - 30, "ca");
      dig("sf" + k, "t/h", 448, y + 9, 84, 4);
    });
    p([[600, 95], [600, 485]], C.steam, 9);
    p([[600, 290], [760, 290], [760, 250]], C.steam, 8, false, [[0, 0.3]]);
    m.valve("tcv", 680, 290, "h", true); tag("ガバナ弁", 680, 254, "ca");
    m.box(700, 170, 180, 80, m.TURB, 2.5); tag("高圧タービン", 790, 180, "eq ca"); dig("tf", "t/h", 748, 210, 90, 4);
    p([[600, 485], [600, 570], [700, 570]], C.steam, 6, false, [[1, 0.4]]);
    m.valve("dump", 640, 570, "h", true); tag("ダンプ弁", 640, 534, "ca");
    m.box(700, 540, 200, 64, null, 2.5); tag("復水器", 800, 548, "eq ca"); dig("df", "t/h", 758, 572, 84, 4);
  }
  // ---------- 主給水 ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, PY = [210, 380];
    m.drum(30, 60, 150, 40); tag("脱気器", 105, 70, "eq ca");
    p([[105, 100], [105, 380]], C.feed, 7);
    PY.forEach(function (y, k) {
      p([[105, y], [400, y]], C.feed, 6, false, [[0, 0.3]]);
      m.valve("fwpS" + (k + 1), 165, y, "h"); tag("吸込弁", 165, y - 30, "ca");
      m.pump(235, y, 14, "r"); tag("MFP-" + (k + 1), 222, y + 20); m.lamp("fwp" + (k + 1), 262, y + 20);
      m.check(290, y, "r"); m.valve("fwpD" + (k + 1), 340, y, "h"); tag("吐出弁", 340, y - 30, "ca");
      dig("fp" + k, "t/h", 170, y + 44, 84, 4);
    });
    p([[400, 210], [400, 380]], C.feed, 8);
    p([[400, 295], [640, 295]], C.feed, 8, false, [[0, 0.5]]);
    m.box(430, 270, 80, 50, null, 2); tag("高圧加熱器", 470, 326, "ca");
    m.valve("fcv", 580, 295, "h", true); tag("給水調節弁", 580, 250, "ca");
    p([[640, 95], [640, 485]], C.feed, 9);
    Y.forEach(function (y, k) {
      p([[640, y], [900, y]], C.feed, 6, false, [[0, 0.75]]); m.arrow(912, y, "r", C.feed); tag("SG-" + (k + 1), 884, y - 26, "ca");
      m.valve("fiv" + (k + 1), 720, y, "h"); tag("FIV-" + (k + 1), 720, y - 30, "ca");
      dig("ff" + k, "t/h", 760, y + 9, 84, 4);
    });
    tag("給水", 420, 410); dig("fwt", "t/h", 420, 426, 90, 4);
  }
  // ---------- 補助給水 ----------
  function pAfw(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, PY = [150, 300, 450];
    m.box(30, 250, 110, 100, null, 2.5); tag("復水タンク", 85, 258, "eq ca"); tag("CST-1", 85, 280, "ca");
    p([[140, 300], [190, 300]], C.cond, 7); p([[190, 150], [190, 450]], C.cond, 7);
    PY.forEach(function (y, k) {
      p([[190, y], [420, y]], C.feed, 6, false, [[0, 0.35]]);
      m.pump(280, y, 14, "r"); m.check(340, y, "r");
      tag(k < 2 ? "AFP-" + (k + 1) : "TDAFP", 266, y + 20); m.lamp(k < 2 ? "afp" + (k + 1) : "tdp", 316, y + 20);
      tag(k < 2 ? "電動" : "タービン動", 266, y - 34);
    });
    p([[60, 590], [280, 590], [280, 466]], C.steam, 5, false, [[0, 0.3]]); m.arrow(52, 590, "r", C.steam); tag("主蒸気から", 30, 600);
    m.valve("afwTs", 170, 590, "h"); tag("蒸気入口弁", 170, 556, "ca");
    p([[420, 150], [420, 450]], C.feed, 8); p([[420, 300], [560, 300]], C.feed, 8, false, [[0, 0.5]]);
    p([[560, 95], [560, 485]], C.feed, 8);
    Y.forEach(function (y, k) {
      p([[560, y], [900, y]], C.feed, 6, false, [[0, 0.78]]); m.arrow(912, y, "r", C.feed); tag("SG-" + (k + 1), 884, y - 26, "ca");
      m.valve("afwD" + (k + 1), 680, y, "h"); tag("出口弁", 680, y - 30, "ca");
      dig("af" + k, "t/h", 730, y + 9, 76, 3);
    });
  }
  // ---------- 加圧器・CVCS ----------
  function pPzr(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, PY = [100, 170];
    p([[40, 40], [420, 40], [420, 64]], C.cool, 5, false, [[0, 0.2]]); tag("一次冷却材 低温側", 30, 50);
    m.valve("spray", 300, 40, "h", true); tag("スプレイ弁", 300, 4, "ca");
    m.box(380, 64, 80, 200, null, 2.5); tag("PZR", 420, 80, "eq ca"); tag("加圧器", 420, 270, "ca");
    dig("pzp", "MPa", 300, 120, 74, 3, 2); dig("pzl", "%", 300, 160, 74, 3);
    PY.forEach(function (y, k) {
      p([[460, y], [720, y]], C.steam, 5, false, [[0, 0.85]]);
      m.valve("porvB" + (k + 1), 530, y, "h"); tag("元弁", 530, y - 30, "ca");
      m.valve("porv" + (k + 1), 630, y, "h"); tag("PORV-" + (k + 1), 630, y - 30, "ca");
    });
    m.box(720, 70, 170, 130, null, 2.5); tag("逃がしタンク", 805, 80, "eq ca"); tag("PRT", 805, 102, "ca");
    p([[420, 264], [420, 320]], C.cool, 7);
    p([[40, 320], [900, 320]], C.cool, 9, false, [[0, 0.1]]); tag("一次冷却材 高温側", 30, 330);
    // 抽出 → 再生熱交換器 → VCT → 充てんポンプ → 充てん
    p([[180, 320], [180, 560], [400, 560]], C.boron, 5, false, [[0, 0.5], [1, 0.5]]);
    m.valve("ltd", 180, 400, "v"); tag("抽出", 194, 386); tag("隔離弁", 194, 404);
    m.box(150, 450, 60, 40, null, 2); tag("再生熱交換器", 222, 462);
    m.box(400, 520, 130, 80, null, 2.5); tag("体積制御タンク", 465, 528, "eq ca"); tag("VCT", 465, 552, "ca");
    p([[530, 560], [800, 560], [800, 320]], C.boron, 5, false, [[0, 0.5], [1, 0.5]]);
    m.pump(620, 560, 13, "r"); tag("充てんポンプ", 596, 582); m.lamp("chp", 668, 582);
    m.valve("chg", 800, 440, "v"); tag("充てん", 814, 426); tag("隔離弁", 814, 444);
    p([[60, 624], [465, 624], [465, 600]], C.boron, 4, false, [[0, 0.5]]); m.arrow(52, 624, "r", C.boron); tag("補給", 30, 596);
    dig("bor", "ppm", 560, 470, 84, 4);
  }

  function R(sim) { return (sim.def && sim.def.mdotSteamRatedKgS ? sim.def.mdotSteamRatedKgS : 1885) * 3.6; }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  window.PPPipeDef = {
    W: 940, H: 644,
    legend: [["steam", "蒸気"], ["feed", "給水"], ["cond", "復水"], ["cool", "冷却材"], ["boron", "ホウ素"]],
    pages: [
      { name: "主蒸気", plate: "21-21", grp: "T", build: pSteam, ma: ["arv"],
        dials: [["tf", "主蒸気", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["arv", "逃がし弁", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["df", "ダンプ", { max: 4000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["sgp", "SG 圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2]] },
      { name: "主給水", plate: "22-21", grp: "T", build: pFeed, ma: ["fw"],
        dials: [["fwt", "給水", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["fp0", "MFP-1", { max: 5000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4],
          ["fp1", "MFP-2", { max: 5000, major: 1000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4], ["sgl", "SG 水位", { max: 150, major: 50, minor: 5, div: 1, unit: "%" }, "%", 3]] },
      { name: "補助給水", plate: "23-21", grp: "T", build: pAfw, ma: [],
        dials: [["afw", "補助給水", { max: 500, major: 100, minor: 5, div: 1, unit: "t/h" }, "t/h", 3], ["sgl", "SG 水位", { max: 150, major: 50, minor: 5, div: 1, unit: "%" }, "%", 3],
          ["sgp", "SG 圧力", { max: 10, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 3, 2], ["fwt", "給水", { max: 8000, major: 2000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 4]] },
      { name: "加圧器・CVCS", plate: "24-21", grp: "R", dialTitle: "計器", build: pPzr, ma: [],
        dials: [["pzp", "一次圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "MPa" }, "MPa", 3, 2], ["pzl", "加圧器水位", { max: 100, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3],
          ["bor", "ホウ素", { max: 2500, major: 500, minor: 5, div: 1, unit: "ppm" }, "ppm", 4], ["tav", "平均温度", { max: 400, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3]] }
    ],
    values: function (st, sim, n) {
      var D = {}, S = {}, V = {}, dial = {}, Rt = R(sim), v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); };
      var fl = function (x, rel, key) { return x > 0.5 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      // 主蒸気
      var tf = Math.max(0, st.steamFlowFrac * Rt), df = Math.max(0, (st.steamDumpFrac || 0) * Rt), arv = Math.max(0, (st.arvFlowFrac || 0) * Rt);
      var msum = 0, k; for (k = 1; k <= 4; k++) msum += F("msiv" + k);
      for (k = 0; k < 4; k++) { var lf = msum > 0 ? (tf + df) * F("msiv" + (k + 1)) / msum : 0; D["sf" + k] = f0(cl(fl(lf, 0.006, "sf" + k), 0, 9999)); V["msiv" + (k + 1)] = v("msiv" + (k + 1)); V["arv" + (k + 1)] = { pos: st.arvP4 ? st.arvP4[k] : st.arvPos || 0 }; V["arvB" + (k + 1)] = v("arvB" + (k + 1)); D["sgp" + k] = Math.max(0, (st.sgP4 ? st.sgP4[k] : st.sgPressureMPa) + n("sgp" + k, 0.004, 3)).toFixed(2); }
      dial.tf = fl(tf, 0.005, "tf"); dial.df = fl(df, 0.01, "df"); dial.arv = fl(arv, 0.01, "arv"); dial.sgp = Math.max(0, st.sgPressureMPa + n("sgp", 0.004, 3));
      D.tf = f0(cl(dial.tf, 0, 9999)); D.df = f0(cl(dial.df, 0, 9999));
      V.tcv = { pos: st.turbineTripped ? 0 : st.turbineValve }; V.dump = { pos: cl((st.steamDumpFrac || 0) / 0.6, 0, 1) };
      // 補助給水の流量(engine-pwr.js の実際の流量。止めた台の分は入らない)
      var dsum = 0, er = st.afwElecRun || [false, false];
      for (k = 1; k <= 4; k++) dsum += F("afwD" + k);
      var afw = Math.max(0, (st.afwFlowFrac || 0) * Rt);
      dial.afw = fl(afw, 0.01, "afw");
      for (k = 0; k < 4; k++) { V["afwD" + (k + 1)] = v("afwD" + (k + 1)); D["af" + k] = f0(cl(afw * F("afwD" + (k + 1)) / Math.max(dsum, 1e-6), 0, 999)); }
      V.afwTs = v("afwTs");
      S.afp1 = { on: !!er[0] && afw > 0 }; S.afp2 = { on: !!er[1] && afw > 0 };   /* 補助給水表示は実流量(afw)に連動 */ S.tdp = { on: !!st.afwOn && !st.afwTsWet && F("afwTs") > 0.3 && st.sgPressureMPa > 0.5, blink: !!st.afwOn && sim.pvGo("afwTs") != null };
      // 主給水
      var fwt = Math.max(0, st.feedFlowFrac * Rt), mfw = Math.max(0, fwt - afw), run = st.mfwRun || [true, true], e = [0, 0], es;
      for (k = 0; k < 2; k++) { e[k] = run[k] ? F("fwpS" + (k + 1)) * F("fwpD" + (k + 1)) : 0; V["fwpS" + (k + 1)] = v("fwpS" + (k + 1)); V["fwpD" + (k + 1)] = v("fwpD" + (k + 1)); }
      var esum0 = e[0] + e[1]; for (k = 0; k < 2; k++) { S["fwp" + (k + 1)] = { on: esum0 > 0 && mfw * e[k] / esum0 > 1 }; }   /* 給水ポンプ表示は台別実流量に連動(BWR pipe の mfw>1 と同じ考え。従来は運転指令のみ) */
      es = e[0] + e[1];
      for (k = 0; k < 2; k++) { dial["fp" + k] = fl(es > 0 ? mfw * e[k] / es : 0, 0.008, "fp" + k); D["fp" + k] = f0(cl(dial["fp" + k], 0, 9999)); }
      var fsum = 0; for (k = 1; k <= 4; k++) fsum += F("fiv" + k);
      for (k = 0; k < 4; k++) { V["fiv" + (k + 1)] = v("fiv" + (k + 1)); D["ff" + k] = f0(cl(fl(fsum > 0 ? mfw * F("fiv" + (k + 1)) / fsum : 0, 0.008, "ff" + k), 0, 9999)); }
      dial.fwt = fl(fwt, 0.006, "fwt"); D.fwt = f0(cl(dial.fwt, 0, 9999));
      V.fcv = { pos: cl(st.feedFlowFrac / 1.3, 0, 1) };
      dial.sgl = cl(st.sgLevelFrac * 100 + n("sgl", 0.4, 4), 0, 150);
      // 加圧器・CVCS
      dial.pzp = Math.max(0, st.primaryPressureMPa + n("pzp", 0.006, 3)); D.pzp = dial.pzp.toFixed(2);
      dial.pzl = cl(st.pressurizerLevelFrac * 100 + n("pzl", 0.3, 4), 0, 100); D.pzl = f0(dial.pzl);
      dial.bor = Math.max(0, st.boronPpm); D.bor = f0(cl(dial.bor, 0, 9999));
      dial.tav = st.tAvgC + n("tav", 0.1, 4);
      for (k = 1; k <= 2; k++) { V["porvB" + k] = v("porvB" + k); var pv = v("porv" + k); V["porv" + k] = st.porvAutoOpen ? { pos: 1, go: null } : pv; }
      V.ltd = v("ltd"); V.chg = v("chg"); V.spray = { pos: st.pressurizerSprayFrac || 0 };
      S.chp = { on: F("chg") > 0.02 };   /* 充填ポンプ表示は充填弁の開度(=充填流れ)に連動(従来は常時点灯) */
      return { d: D, s: S, v: V, dial: dial };
    }
  };
  if (window.PPSMA) {
    PPSMA.add({ id: "arv", name: "逃がし弁", tag: "PCV-21", grp: "T", auto: true, stroke: 10, ramp: 30,
      get: function (s) { return s.arvPos || 0; }, set: function (s, v) { s.setArv(v); },
      isAuto: function (s) { return s.arvAuto !== false; }, setAuto: function (s, on) { s.setArvAuto(on); } });
  }
})();
