/* 9号機(M701JAC 1 軸型コンバインドサイクル)の配管操作の盤(系統盤の区画)。js/plant-pipe.js が描いて動かす。2026-12-09。
 * 弁の構成は 1 軸型 CC(GT+3 圧 HRSG+再熱 ST)の一般的な作りにならう(火力原子力発電技術協会「コンバインドサイクル発電」、US DOE/NETL の CC プラント資料)。
 *   燃料ガス: 燃料ガス元弁(電動。閉めると供給圧が下がり、燃料に上限 → 失火でトリップ。全開でないと点火できない)。燃料調節弁(FCV-61)は主操作盤の調節計。
 *   HRSG 蒸気: 高圧・中圧・低圧の主蒸気止め弁(閉めた分はバイパスで復水器へ逃げ、ST の出力が下がる)。
 *   循環水: 循環水ポンプ 2 台(各 50%)の吐出弁。弁の計算は js/plants/engine-gtcc.js。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C;
  var EN = {
    "燃料ガス": "FUEL GAS", "HRSG 蒸気": "HRSG STEAM", "循環水": "CIRC WATER", "ガス供給": "GAS SUPPLY", "燃料ガス元弁": "FUEL GAS ISOL V",
    "燃料調節弁": "FUEL CONTROL V", "燃焼器": "COMBUSTOR", "圧縮機": "COMPRESSOR", "タービン": "TURBINE", "燃料流量": "FUEL FLOW", "上限": "LIMIT",
    "吸気": "INLET AIR", "排ガス": "EXHAUST", "排熱回収ボイラ": "HRSG", "高圧": "HP", "中圧": "IP", "低圧": "LP", "主蒸気止め弁": "STEAM STOP V",
    "バイパス弁": "BYPASS V", "蒸気タービン": "STEAM TURBINE", "復水器へ": "TO CONDENSER", "高圧蒸気": "HP STEAM", "中圧蒸気": "IP STEAM", "低圧蒸気": "LP STEAM",
    "ST 出力": "ST OUTPUT", "取水": "INTAKE", "放水": "OUTFALL", "復水器": "CONDENSER", "吐出弁": "DISCH V", "復水器圧力": "COND PRESS",
    "循環水温度": "CW TEMP", "計器": "INSTRUMENTS", "排ガス温度": "EXHAUST TEMP", "GT 出力": "GT OUTPUT"
  };
  if (typeof I18N !== "undefined") Object.keys(EN).forEach(function (k) { if (I18N[k] == null) I18N[k] = EN[k]; if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k; });

  // ---------- 燃料ガス ----------
  function pFuel(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig;
    p([[30, 300], [420, 300]], C.fuel, 7, false, [[0, 0.15]]); m.arrow(22, 300, "r", C.fuel); tag("ガス供給", 20, 312);
    m.valve("fgIso", 160, 300, "h"); tag("燃料ガス元弁", 160, 268, "ca");
    m.valve("fcv", 300, 300, "h", true); tag("燃料調節弁", 300, 256, "ca"); tag("FCV-61", 300, 330, "ca");
    dig("fcap", "kg/s", 136, 336, 96, 3, 1); tag("上限", 100, 344);
    p([[420, 300], [420, 380]], C.fuel, 7);
    m.box(370, 380, 100, 60, null, 2.5); tag("燃焼器", 420, 390, "eq ca"); dig("ff", "kg/s", 380, 410, 82, 3, 1);
    p([[40, 500], [250, 500]], C.air, 10, false, [[0, 0.5]]); tag("吸気", 40, 488);
    m.box(250, 460, 120, 80, null, 2.5); tag("圧縮機", 310, 470, "eq ca");
    p([[370, 500], [420, 500], [420, 440]], C.air, 9); p([[470, 410], [520, 410], [520, 500], [570, 500]], C.flue, 10);
    m.box(570, 460, 120, 80, m.TURB, 2.5); tag("タービン", 630, 470, "eq ca"); dig("gt", "MW", 590, 500, 82, 3);
    p([[690, 500], [900, 500]], C.flue, 12, false, [[0, 0.5]]); m.arrow(912, 500, "r", C.flue); tag("排ガス", 860, 488);
    dig("ext", "℃", 760, 520, 80, 3);
  }
  // ---------- HRSG 蒸気 ----------
  function pSteam(m) {
    var p = m.pipe, tag = m.tag, dig = m.dig, R = [["hp", "高圧", 180, C.steam], ["ip", "中圧", 320, C.reheat], ["lp", "低圧", 460, C.steam]];
    m.box(30, 120, 140, 420, null, 2.5); tag("排熱回収ボイラ", 100, 130, "eq ca");
    R.forEach(function (r) {
      var y = r[2], id = r[0];
      p([[170, y], [640, y]], r[3], id === "lp" ? 6 : 7, false, [[0, 0.75]]);
      tag(r[1], 182, y - 26); dig(id + "f", "t/h", 190, y + 14, 84, 4);
      m.valve(id + "SV", 320, y, "h"); tag("主蒸気止め弁", 320, y - 30, "ca");
      p([[400, y], [400, y + 60], [560, y + 60]], r[3], 4); m.valve(id + "BP", 470, y + 60, "h", true); tag("バイパス弁", 470, y + 30, "ca");
      m.arrow(572, y + 60, "r", r[3]); tag("復水器へ", 580, y + 52);
    });
    p([[640, 180], [640, 460]], C.steam, 8); p([[640, 320], [700, 320]], C.steam, 9);
    m.box(700, 260, 200, 120, m.TURB, 2.5); tag("蒸気タービン", 800, 270, "eq ca"); dig("st", "MW", 750, 310, 96, 3);
    dig("hpp", "MPa", 750, 340, 96, 3, 1);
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
  window.PPPipeDef = {
    W: 940, H: 644, digCls: "win num",
    legend: [["fuel", "燃料ガス"], ["steam", "蒸気"], ["cw", "循環水"]],
    pages: [
      { name: "燃料ガス", plate: "51-21", grp: "R", build: pFuel, ma: [],
        dials: [["ff", "燃料流量", { max: 40, major: 10, minor: 5, div: 1, unit: "kg/s" }, "kg/s", 3, 1], ["gt", "GT 出力", { max: 600, major: 100, minor: 5, div: 1, unit: "MW" }, "MW", 3],
          ["ext", "排ガス温度", { max: 800, major: 200, minor: 4, div: 1, unit: "℃" }, "℃", 3]] },
      { name: "HRSG 蒸気", plate: "52-21", grp: "T", build: pSteam, ma: [],
        dials: [["hpf", "高圧蒸気", { max: 800, major: 200, minor: 4, div: 1, unit: "t/h" }, "t/h", 4], ["ipf", "中圧蒸気", { max: 200, major: 50, minor: 5, div: 1, unit: "t/h" }, "t/h", 4],
          ["lpf", "低圧蒸気", { max: 200, major: 50, minor: 5, div: 1, unit: "t/h" }, "t/h", 4], ["st", "ST 出力", { max: 400, major: 100, minor: 5, div: 1, unit: "MW" }, "MW", 3]] },
      { name: "循環水", plate: "53-21", grp: "T", build: pCw, ma: [], dialTitle: "計器",
        dials: [["cwf", "循環水", { max: 40000, major: 10000, minor: 5, div: 1000, unit: "t/h" }, "t/h", 5], ["cp", "復水器圧力", { max: 20, major: 5, minor: 5, div: 1, unit: "kPa" }, "kPa", 3, 1],
          ["cwt", "循環水温度", { max: 40, major: 10, minor: 5, div: 1, unit: "℃" }, "℃", 3]] }
    ],
    values: function (st, sim, n) {
      var D = {}, S = {}, V = {}, dial = {}, v = function (id) { return PPPipe.v(sim, id); }, F = function (id) { return sim.pvF(id); }, k;
      var fl = function (x, rel, key) { return x > 0.05 ? Math.max(0, x * (1 + n(key, rel, 1.5))) : 0; };
      // 燃料ガス
      dial.ff = fl(st.fuelFlowKgS, 0.006, "ff"); D.ff = cl(dial.ff, 0, 99.9).toFixed(1); D.fcap = (st.fuelCapKgS == null ? 40 : st.fuelCapKgS).toFixed(1);
      dial.gt = Math.max(0, st.gtPowerMW + n("gt", 0.6, 2)); D.gt = f0(cl(dial.gt, 0, 999));
      dial.ext = st.exhaustTempC + n("ext", 0.4, 3); D.ext = f0(cl(dial.ext, 0, 999));
      V.fgIso = v("fgIso"); V.fcv = { pos: cl((sim.fuelCmdKgS || 0) / 60, 0, 1) };
      // HRSG 蒸気(止め弁を閉めた分はバイパス弁が開いて復水器へ)
      [["hp", st.hpSteamFlowKgS], ["ip", st.ipSteamFlowKgS], ["lp", st.lpSteamFlowKgS]].forEach(function (r) {
        var id = r[0], f = Math.max(0, (r[1] || 0) * 3.6);
        dial[id + "f"] = fl(f, 0.006, id + "f"); D[id + "f"] = f0(cl(dial[id + "f"], 0, 9999));
        V[id + "SV"] = v(id + "SV"); V[id + "BP"] = { pos: f > 1 ? cl(st.stTripped ? 1 : 1 - F(id + "SV"), 0, 1) : 0 };
      });
      dial.st = Math.max(0, st.stPowerMW + n("st", 0.4, 2)); D.st = f0(cl(dial.st, 0, 999)); D.hpp = Math.max(0, st.hpSteamPressureMPa).toFixed(1);
      // 循環水(定格 約 6,250 kg/s = 22,500 t/h)
      var cwf = 22500 * (st.cwEffFrac == null ? 1 : st.cwEffFrac);
      dial.cwf = fl(cwf, 0.004, "cwf"); D.cwf = f0(cl(dial.cwf, 0, 99999)); dial.cp = Math.max(0, st.condPressureKPa + n("cp", 0.05, 4)); D.cp = dial.cp.toFixed(1);
      dial.cwt = (st.cwTempC == null ? 20 : st.cwTempC) + n("cwt", 0.05, 6);
      for (k = 0; k < 2; k++) { V["cwD" + (k + 1)] = v("cwD" + (k + 1)); S["cwp" + k] = { on: (st.cwFlowFrac == null ? 1 : st.cwFlowFrac) > 0.05 && (st.cwEffFrac == null || st.cwEffFrac > 0.02) && F("cwD" + (k + 1)) > 0.02 }; }   /* 実効流量と吐出弁に連動 */
      return { d: D, s: S, v: V, dial: dial };
    }
  };
})();
