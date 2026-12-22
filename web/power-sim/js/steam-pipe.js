/* 8号機(N600-16.7/538/538。亜臨界ドラムボイラ・再熱タービン)の配管操作の盤(系統盤の区画)。js/plant-pipe.js が描いて動かす。2026-12-09。
 * 弁の構成は 600MW 級の汽力発電所にならう(火力原子力発電技術協会「火力発電所の運転」、US DOE/NETL のプラント資料)。
 *   主蒸気: 主蒸気元弁 2 系列(電動、60 秒)、ドラムの電磁逃がし弁 ERV ×2(手で開ける。19.6 MPa で自動)。HP バイパス弁は自動(表示のみ)。
 *   給水: タービン駆動の給水ポンプ A・B と予備の電動 C の吸込弁・吐出弁、給水調節弁(調節計)、給水元弁。給水が足りないとランバック・C が自動起動。
 *   循環水: 循環水ポンプ 2 台(各 50%)の吐出弁。閉めると復水器の真空が下がる。弁の計算は js/plants/engine-steam.js。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C;
  var EN = {
    "主蒸気": "MAIN STEAM", "給水": "FEEDWATER", "循環水": "CIRC WATER", "ドラム": "DRUM", "過熱器": "SUPERHEATER", "主蒸気元弁": "BOILER STOP V",
    "逃がし弁": "RELIEF V", "大気へ": "TO ATM", "加減弁": "CONTROL V", "高圧タービン": "HP TURBINE", "HP バイパス弁": "HP BYPASS V", "再熱器へ": "TO REHEATER",
    "ドラム圧力": "DRUM PRESS", "主蒸気温度": "MS TEMP", "脱気器": "DEAERATOR", "吸込弁": "SUCTION V", "吐出弁": "DISCH V", "タービン駆動": "TURBINE-DRIVEN",
    "電動 (予備)": "MOTOR (STANDBY)", "高圧給水加熱器": "HP FW HEATER", "給水調節弁": "FEED REG V", "給水元弁": "FEED STOP V", "節炭器": "ECONOMIZER",
    "ドラム水位": "DRUM LEVEL", "取水": "INTAKE", "放水": "OUTFALL", "復水器": "CONDENSER", "復水器圧力": "COND PRESS", "循環水温度": "CW TEMP", "計器": "INSTRUMENTS"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  // ---------- 主蒸気 ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    m.drum(40, 250, 200, 56); tag("ドラム", 140, 262, "eq ca"); dig("dp", "MPa", 70, 320, 84, 3, 1); dig("dl", "mm", 160, 320, 70, 4);
    [100, 180].forEach(function (x, k) {
      p([[x, 250], [x, 160]], C.steam, 5); m.arrow(x, 152, "u", C.steam); m.valve("erv" + (k + 1), x, 200, "v"); tag("ERV-" + (k + 1), x + 14, 188);
    });
    tag("大気へ", 110, 120);
    p([[240, 278], [300, 278]], C.steam, 8); m.box(300, 248, 80, 60, null, 2); tag("過熱器", 340, 312, "ca");
    p([[380, 278], [420, 278], [420, 200], [420, 360]], C.steam, 8);
    [200, 360].forEach(function (y, k) {
      p([[420, y], [700, y]], C.steam, 7, false, [[0, 0.5]]);
      m.valve("bsv" + (k + 1), 500, y, "h"); tag("主蒸気元弁", 500, y - 30, "ca"); tag(k ? "B" : "A", 474, y + 14);
      m.valve("cv" + k, 640, y, "h", true); tag("加減弁", 640, y - 36, "ca");
    });
    p([[700, 200], [700, 360]], C.steam, 8); p([[700, 280], [760, 280]], C.steam, 8);
    m.box(760, 230, 150, 100, m.TURB, 2.5); tag("高圧タービン", 835, 240, "eq ca"); dig("mf", "t/h", 790, 272, 90, 4);
    p([[560, 360], [560, 520], [700, 520]], C.steam, 5, false, [[1, 0.5]]); m.arrow(712, 520, "r", C.steam); tag("再熱器へ", 720, 512);
    m.valve("hpb", 560, 450, "v", true); tag("HP バイパス弁", 574, 438);
    dig("bpf", "t/h", 580, 470, 84, 4); dig("mt", "℃", 790, 300, 90, 3);
  }
  // ---------- 給水 ----------
  function pFeed(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, PY = [150, 300, 450];
    m.drum(20, 60, 150, 40); tag("脱気器", 95, 70, "eq ca");
    p([[95, 100], [95, 450]], C.feed, 7);
    PY.forEach(function (y, k) {
      p([[95, y], [420, y]], C.feed, 6, false, [[0, 0.3]]);
      m.valve("bfpS" + (k + 1), 155, y, "h"); tag("吸込弁", 155, y - 30, "ca");
      m.pump(230, y, 14, "r"); tag("BFP-" + "ABC"[k], 216, y + 20); m.lamp("bfp" + k, 262, y + 20);
      tag(k < 2 ? "タービン駆動" : "電動 (予備)", 196, y - 52);
      m.check(290, y, "r"); m.valve("bfpD" + (k + 1), 350, y, "h"); tag("吐出弁", 350, y - 30, "ca");
      dig("bp" + k, "t/h", 160, y + 44, 84, 4);
    });
    p([[420, 150], [420, 450]], C.feed, 8);
    p([[420, 300], [780, 300]], C.feed, 8, false, [[0, 0.3]]); p([[840, 276], [840, 190]], C.feed, 8, false, [[0, 0.5]]);
    m.box(450, 276, 80, 48, null, 2); tag("高圧給水加熱器", 490, 330, "ca");
    m.valve("fcv", 600, 300, "h", true); tag("給水調節弁", 600, 256, "ca");
    m.valve("fwStop", 700, 300, "h"); tag("給水元弁", 700, 270, "ca");
    m.box(780, 276, 120, 48, null, 2); tag("節炭器", 840, 332, "ca");
    m.drum(760, 140, 160, 50); tag("ドラム", 840, 150, "eq ca"); dig("dl", "mm", 800, 100, 80, 4);
    tag("給水", 460, 400); dig("fwt", "t/h", 460, 416, 90, 4);
  }
  // ---------- 循環水 ----------
  function pCw(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    p([[30, 300], [120, 300]], C.cw, 9, false, [[0, 0.4]]); m.arrow(22, 300, "r", C.cw); tag("取水", 20, 312);
    p([[120, 200], [120, 400]], C.cw, 9);
    [200, 400].forEach(function (y, k) {
      p([[120, y], [460, y]], C.cw, 8, false, [[0, 0.86]]);
      m.pump(220, y, 16, "r"); tag("CWP-" + (k + 1), 204, y + 22); m.lamp("cwp" + k, 252, y + 22);
      m.check(290, y, "r"); m.valve("cwD" + (k + 1), 360, y, "h"); tag("吐出弁", 360, y - 30, "ca");
    });
    p([[460, 200], [460, 400]], C.cw, 10); p([[460, 300], [560, 300]], C.cw, 10);
    m.box(560, 220, 220, 160, null, 2.5); tag("復水器", 670, 230, "eq ca"); dig("cp", "kPa", 630, 300, 84, 3, 1);
    p([[780, 300], [900, 300]], C.cw, 10, false, [[0, 0.5]]); m.arrow(912, 300, "r", C.cw); tag("放水", 880, 312);
    dig("cwf", "t/h", 480, 420, 96, 5);
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v)); }
  var DT = function (max, major) { return { max: max, major: major, minor: 5, div: max >= 4000 ? 1000 : 1, unit: "t/h" }; };
  window.PPPipeDef = {
    W: 940, H: 644, digCls: "dwin num",
    legend: [["steam", "蒸気"], ["feed", "給水"], ["cw", "循環水"]],
    pages: [
      { name: "主蒸気", plate: "41-21", grp: "T", build: pSteam, ma: [],
        dials: [["mf", "主蒸気", DT(2400, 400), "t/h", 4], ["dp", "ドラム圧力", { max: 25, major: 5, minor: 5, div: 1, unit: "MPa" }, "MPa", 3, 1],
          ["mt", "主蒸気温度", { max: 600, major: 100, minor: 5, div: 1, unit: "℃" }, "℃", 3], ["ev", "逃がし弁", DT(400, 100), "t/h", 3]] },
      { name: "給水", plate: "42-21", grp: "T", build: pFeed, ma: ["fw"],
        dials: [["fwt", "給水", DT(2400, 400), "t/h", 4], ["bp0", "BFP-A", DT(1600, 400), "t/h", 4], ["bp1", "BFP-B", DT(1600, 400), "t/h", 4],
          ["dl", "ドラム水位", { min: -300, max: 300, major: 100, minor: 5, div: 1, unit: "mm" }, "mm", 4]] },
      { name: "循環水", plate: "43-21", grp: "T", build: pCw, ma: [], dialTitle: "計器",
        dials: [["cwf", "循環水", { max: 80000, major: 20000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5], ["cp", "復水器圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "kPa" }, "kPa", 3, 1],
          ["cwt", "循環水温度", { max: 40, major: 10, minor: 5, div: 1, unit: "℃" }, "℃", 3]] }
    ],
    values: function (st, sim, n) {
      var D = {}, S = {}, V = {}, dial = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k;
      var fl = function (x, rel, key) { return x > 0.5 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      // 主蒸気
      var mf = Math.max(0, st.steamFlowKgS * 3.6), bp = Math.max(0, (st.bypassKgS || 0) * 3.6), ev = Math.max(0, (st.ervKgS || 0) * 3.6);
      dial.mf = fl(mf, 0.005, "mf"); dial.ev = fl(ev, 0.01, "ev"); dial.dp = Math.max(0, st.drumPressureMPa + n("dp", 0.01, 3)); dial.mt = st.mainSteamTempC + n("mt", 0.3, 4);
      D.mf = f0(cl(dial.mf, 0, 9999)); D.bpf = f0(cl(fl(bp, 0.01, "bp"), 0, 9999)); D.dp = dial.dp.toFixed(1); D.mt = f0(cl(dial.mt, 0, 999));
      V.bsv1 = v("bsv1"); V.bsv2 = v("bsv2"); V.erv1 = st.drumPressureMPa > 19.6 ? { pos: 1 } : v("erv1"); V.erv2 = st.drumPressureMPa > 19.6 ? { pos: 1 } : v("erv2");
      V.cv0 = V.cv1 = { pos: st.turbineTripped ? 0 : cl(st.govValve || 0, 0, 1) }; V.hpb = { pos: cl(bp / 576, 0, 1) };
      dial.dl = cl((st.drumLevelIndicatedMm || 0) + n("dl", 3, 4), -300, 300); D.dl = f0(dial.dl);
      // 給水
      var fwt = Math.max(0, st.feedFlowKgS * 3.6), run = st.bfpRun || [true, true], e = [], es = 0;
      for (k = 0; k < 3; k++) {
        var on = k < 2 ? !!run[k] : !!st.mdbfpRunning;
        e[k] = on ? F("bfpS" + (k + 1)) * F("bfpD" + (k + 1)) * (k < 2 ? 330 : 160) : 0; es += e[k];
        V["bfpS" + (k + 1)] = v("bfpS" + (k + 1)); V["bfpD" + (k + 1)] = v("bfpD" + (k + 1)); S["bfp" + k] = { on: on };   /* 点灯は下の流量配分で上書きする */
      }
      for (k = 0; k < 3; k++) { dial["bp" + k] = fl(es > 0 ? fwt * e[k] / es : 0, 0.008, "bp" + k); D["bp" + k] = f0(cl(dial["bp" + k], 0, 9999)); S["bfp" + k] = { on: (es > 0 ? fwt * e[k] / es : 0) > 0.5 }; }   /* 給水ポンプ表示は台別実流量に連動(BWR pipe と同じ考え。従来は運転指令のみ) */
      dial.fwt = fl(fwt, 0.006, "fwt"); D.fwt = f0(cl(dial.fwt, 0, 9999)); V.fcv = { pos: cl(st.feedValve || 0, 0, 1) }; V.fwStop = v("fwStop");
      // 循環水(定格 約 20,000 kg/s = 72,000 t/h)
      var cwf = 72000 * (st.cwEffFrac == null ? 1 : st.cwEffFrac);
      dial.cwf = fl(cwf, 0.004, "cwf"); D.cwf = f0(cl(dial.cwf, 0, 99999)); dial.cp = Math.max(0, st.condPressureKPa + n("cp", 0.05, 4)); D.cp = dial.cp.toFixed(1);
      dial.cwt = st.cwTempC + n("cwt", 0.05, 6);
      for (k = 0; k < 2; k++) { V["cwD" + (k + 1)] = v("cwD" + (k + 1)); S["cwp" + k] = { on: (st.cwFlowFrac || 0) > 0.05 && F("cwD" + (k + 1)) > 0.02 }; }   /* 吐出弁が閉じていれば流れなし */
      return { d: D, s: S, v: V, dial: dial };
    }
  };
})();
