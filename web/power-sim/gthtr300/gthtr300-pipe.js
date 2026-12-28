/* 7号機 GTHTR300 (高温ガス炉ガスタービン発電) の配管操作の盤 (系統盤の区画)。
 * 2 区画: He 1次系・在庫・SCS / 前置冷却器・空冷・VCS。
 * SCS 逆流・過圧阻止 (>300 rpm / >4.5 MPa)・He 在庫充抜弁・乾式空冷ダンパ・受動 VCS ダンパを操作できる。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var C = PPMimic.C, HE_HOT = "#c86b3a", HE_COOL = "#5a889a";

  // ---------- 盤 1: He 1次系・在庫・SCS (31-21) ----------
  function pHeScs(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("HTGR 炉心・主He隔離・バイパス", 12, 6, "sec");
    tag("He インベントリ (貯蔵タンク・充抜弁)", 432, 6, "sec");
    tag("停止時冷却系 SCS (主GT停止時)", 872, 6, "sec");

    // 左上: 原子炉 + 主He隔離 heIso + バイパス隔離 bypIso
    m.raw('<rect x="24" y="48" width="166" height="168" rx="18" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.5"/>');
    m.box(32, 78, 150, 108, null, 2); tag("GTHTR300 炉心", 107, 54, "eq ca");
    note("出力", 40, 84); dig("pw", "%", 40, 98, 60, 4, 1);
    note("出口", 108, 84); dig("to", "℃", 108, 98, 68, 3);
    note("黒鉛", 40, 134); dig("tg", "℃", 40, 148, 60, 3);
    note("圧力", 108, 134); dig("p", "MPa", 108, 148, 68, 4, 2);
    p([[190, 92], [404, 92]], HE_HOT, 7, false, [[0, 0.2], [0, 0.85]]);
    m.arrow(410, 92, "r", HE_HOT); tag("GT へ", 412, 62, "ra");
    m.valve("heIso", 286, 92, "h", false, 8); tag("主He隔離弁", 286, 62, "ca");
    p([[404, 176], [190, 176]], HE_COOL, 6, false, [[0, 0.2]]);
    m.arrow(410, 176, "l", HE_COOL); tag("再生器から", 414, 188, "ra");
    m.valve("bypIso", 286, 176, "h", false, 8); tag("バイパス隔離", 286, 146, "ca");

    // 左下: He 精製系 (purIn / purOut)
    m.raw('<rect x="24" y="238" width="376" height="136" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("He 精製系 (純化)", 36, 246);
    p([[46, 304], [378, 304]], HE_COOL, 5, false, [[0, 0.14], [0, 0.86]]);
    m.arrow(40, 304, "r", HE_COOL); m.arrow(390, 304, "r", HE_COOL); tag("1次系から", 36, 314); tag("1次系へ", 394, 314, "ra");
    m.valve("purIn", 108, 304, "h", false, 8); tag("精製入口", 108, 276, "ca");
    m.box(168, 282, 86, 44, "#c8c5b5", 2); note("He 精製塔", 211, 298, "ca");
    m.valve("purOut", 316, 304, "h", false, 8); tag("精製出口", 316, 276, "ca");
    note("主流量", 44, 344); dig("fl", "kg/s", 104, 340, 74, 3);
    note("入口温度", 214, 344); dig("ti", "℃", 284, 340, 74, 3);

    // 中: He 貯蔵タンク + 充抜弁 (heChg / tkHi / heDis / tkLo)
    m.raw('<rect x="736" y="68" width="104" height="194" rx="22" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="2.2"/>');
    tag("He タンク", 788, 82, "ca");
    note("残量", 754, 114); dig("tk", "%", 754, 130, 68, 3);
    note("在庫", 754, 174); dig("inv", "%", 754, 190, 68, 3);
    p([[736, 116], [444, 116]], HE_COOL, 6, false, [[0, 0.15]]);
    m.valve("tkHi", 662, 116, "h", false, 8); tag("高圧タンク弁", 662, 86, "ca");
    m.valve("heChg", 530, 116, "h", false, 8); tag("He 充填弁", 530, 86, "ca");
    m.arrow(440, 116, "l", HE_COOL); tag("1次系へ", 438, 128);
    p([[444, 224], [736, 224]], HE_HOT, 6, false, [[0, 0.15]]);
    m.valve("heDis", 530, 224, "h", false, 8); tag("He 抜出弁", 530, 194, "ca");
    m.valve("tkLo", 662, 224, "h", false, 8); tag("低圧タンク弁", 662, 194, "ca");
    m.arrow(734, 224, "r", HE_HOT); m.arrow(442, 224, "r", HE_HOT); tag("1次系から", 438, 236);

    note("回転数", 442, 286); dig("rpm", "rpm", 442, 300, 92, 4);
    note("電気出力", 554, 286); dig("mw", "MW", 554, 300, 92, 4);
    note("バイパス", 666, 286); dig("byp", "%", 666, 300, 82, 3);
    m.strip("p", 442, 344, 190, "0", "8", "MPa", 0.88);
    m.strip("inv", 652, 344, 184, "0", "100", "%");

    // 右: 停止時冷却系 SCS (scsIn / SCS 循環機 / 冷却器 / scsOut)
    m.raw('<rect x="878" y="52" width="364" height="322" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("逆流・過圧インターロック (>600rpm 自動閉)", 892, 62);
    p([[898, 138], [1164, 138], [1164, 266], [898, 266]], C.cw, 6, false, [[0, 0.1], [2, 0.7]]); m.arrow(892, 138, "r", C.cw); m.arrow(892, 266, "l", C.cw); tag("1次系から", 888, 148); tag("1次系へ", 888, 276);
    m.valve("scsIn", 964, 138, "h", false, 8); tag("SCS 入口弁", 964, 108, "ca");
    m.pump(1058, 138, 13, "r"); m.lamp("scs", 1046, 158); tag("SCS 循環機", 1076, 156);
    m.box(1122, 178, 84, 50, null, 2); note("SCS 冷却器", 1164, 200, "ca");
    m.valve("scsOut", 1018, 266, "h", false, 8); tag("SCS 出口弁", 1018, 236, "ca");
    note("SCS 流量", 898, 314); dig("scsf", "kg/s", 898, 328, 92, 3, 1);
    note("SCS 除熱", 1014, 314); dig("qscs", "MW", 1014, 328, 92, 3, 1);
    note("燃料温度", 1126, 314); dig("tf", "℃", 1126, 328, 98, 4);
  }

  // ---------- 盤 2: 前置冷却器・空冷・VCS (37-21) ----------
  function pCoolVcs(m) {
    var p = m.pipe, tag = m.tag, note = m.note, dig = m.dig;
    tag("ガスタービン・再生器・前置冷却器", 12, 6, "sec");
    tag("乾式空冷送風機 1〜4・入口ダンパ", 442, 6, "sec");
    tag("受動 炉容器冷却系 VCS (自然通風)", 876, 6, "sec");

    // 左: GT・圧縮機・再生器・前置冷却器 + pcByp
    // GT → 再生器(高温側) → 前置冷却器 → 圧縮機 → 再生器(低温側) → 炉心
    p([[24, 106], [48, 106]], HE_HOT, 6); m.arrow(20, 106, "r", HE_HOT); tag("炉心から", 14, 44);
    p([[126, 140], [126, 160], [300, 160], [300, 116]], HE_HOT, 6, false, [[1, 0.7]]);
    p([[364, 116], [364, 176]], HE_COOL, 6, false, [[0, 0.78]]);
    p([[262, 204], [160, 204], [160, 132]], HE_COOL, 6, true, [[0, 0.75]]); m.hop(160, 160, "v", 6);
    p([[232, 98], [262, 98]], HE_COOL, 6);
    p([[402, 88], [414, 88]], HE_COOL, 6); m.arrow(420, 88, "r", HE_COOL); tag("炉心へ", 424, 44, "ra");
    p([[364, 134], [416, 134], [416, 252], [232, 252], [232, 204]], HE_COOL, 5, false, [[2, 0.2]]);
    m.raw('<path d="M48 84 L138 66 V146 L48 128 Z" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="2.2"/>'); tag("GT", 93, 98, "eq ca");
    m.raw('<path d="M146 76 L232 88 V124 L146 136 Z" fill="#b7c2c4" stroke="' + m.INK + '" stroke-width="2.2"/>'); tag("圧縮機", 188, 98, "eq ca");
    m.raw('<path d="M138 106 H146" stroke="' + m.INK + '" stroke-width="4"/>');
    m.box(262, 60, 140, 56, null, 2); tag("再生熱交換器", 332, 66, "ca"); dig("trh", "℃", 293, 84, 78, 3);
    m.box(262, 176, 140, 56, null, 2); tag("前置冷却器", 332, 182, "ca"); dig("qpc", "MW", 293, 200, 78, 3);
    m.valve("pcByp", 324, 252, "h", false, 8); tag("冷却器バイパス弁", 324, 266, "ca");
    note("タービン出口", 38, 294); dig("tto", "℃", 38, 308, 86, 3);
    note("圧縮機入口", 148, 294); dig("tci", "℃", 148, 308, 86, 3, 1);
    note("圧縮機出口", 258, 294); dig("tco", "℃", 258, 308, 86, 3);
    note("外気温度", 38, 340); dig("tamb", "℃", 38, 354, 86, 3);
    note("バイパス", 148, 340); dig("byp2", "%", 148, 354, 86, 3);

    // 中: 送風機 1..4 + fanD1..4
    p([[460, 82], [460, 334]], C.air, 6);
    p([[826, 82], [826, 334]], C.air, 6);
    p([[446, 208], [460, 208]], C.air, 6); m.arrow(444, 208, "r", C.air); p([[826, 208], [842, 208]], C.air, 6); m.arrow(850, 208, "r", C.air); tag("大気", 429, 218); tag("大気", 862, 218, "ra");
    [82, 166, 250, 334].forEach(function (y, k) {
      var n = k + 1;
      p([[460, y], [826, y]], C.air, 6, false, [[0, 0.12]]);
      m.pump(554, y, 12, "r"); m.lamp("fn" + k, 542, y + 18); tag("送風機-" + n, 574, y + 16);
      m.valve("fanD" + n, 718, y, "h", false, 8); if (k === 0) tag("送風機ダンパ", 718, y - 28, "ca");
    });

    // 右: 受動 炉容器冷却系 VCS (vcsD1 / vcsD2)
    m.raw('<rect x="882" y="52" width="360" height="322" fill="none" stroke="#5c6058" stroke-width="1.2"/>');
    tag("常時開 (閉鎖で受動除熱 喪失警報)", 896, 62);
    p([[904, 138], [1190, 138], [1190, 162]], C.air, 6, false, [[0, 0.12], [0, 0.8]]); m.arrow(898, 138, "r", C.air); tag("大気", 896, 148);
    m.box(1144, 162, 92, 46, null, 2); note("炉容器冷却パネル", 1190, 180, "ca");
    m.valve("vcsD1", 1020, 138, "h", false, 8); tag("VCS 吸気ダンパ A", 1020, 108, "ca");
    p([[1190, 208], [1190, 232], [904, 232]], C.air, 6, false, [[1, 0.2], [1, 0.88]]); m.arrow(896, 232, "l", C.air); tag("大気へ", 896, 242);
    m.valve("vcsD2", 1020, 232, "h", false, 8); tag("VCS 排気ダンパ B", 1020, 202, "ca");
    note("VCS 除熱", 904, 304); dig("qvcs", "MW", 904, 318, 96, 3, 2);
    note("黒鉛温度", 1024, 304); dig("tg2", "℃", 1024, 318, 96, 4);
    note("燃料温度", 1138, 304); dig("tf2", "℃", 1138, 318, 92, 4);
  }

  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function f0(v) { return String(Math.round(v || 0)); }
  window.PPPipeDef = {
    W: 1264, H: 400, digCls: "dwin num",
    getSim: function () { return window.gthtrSim && window.gthtrSim(); },
    legend: [["hot", "高温 He"], ["cool", "低温 He"], ["cw", "SCS 冷却"], ["air", "空冷・VCS"]],
    pages: [
      { name: "He 1次系・在庫・SCS", short: "He 1次系・SCS", plate: "31-21", grp: "R", dialTitle: "He 1次系 計器", build: pHeScs, ma: [], seams: [420, 860],
        dials: [
          ["p", "He 圧力", { max: 8, major: 2, minor: 4, div: 1, unit: "MPa" }, "MPa", 4, 2],
          ["to", "炉心出口", { max: 1000, major: 200, minor: 4, div: 1, unit: "℃" }, "℃", 4],
          ["fl", "He 流量", { max: 500, major: 100, minor: 5, div: 1, unit: "kg/s" }, "kg/s", 3],
          ["inv", "He 在庫", { max: 100, major: 20, minor: 4, div: 1, unit: "%" }, "%", 3]
        ],
        rec: { title: "He 1次系 記録計", plate: "31-29", series: [
          ["p", "He 圧力", 0, 8, "#b8321f", "MPa"], ["to", "炉心出口", 0, 1000, "#27407e", "℃"],
          ["fl", "He 流量", 0, 500, "#2f7a3e", "kg/s"], ["inv", "He 在庫", 0, 100, "#8a5a14", "%"]
        ] },
        valves: [["heIso", "主He隔離弁"], ["bypIso", "バイパス隔離"], ["scsIn", "SCS 入口弁"], ["scsOut", "SCS 出口弁"], ["heChg", "He 充填弁"], ["heDis", "He 抜出弁"], ["tkHi", "高圧タンク弁"], ["tkLo", "低圧タンク弁"], ["purIn", "精製入口"], ["purOut", "精製出口"]],
        lamps: [["heOp", "主He 開通", "rd"], ["scsOp", "SCS 開通", "am"], ["scsBlk", "SCS 阻止", "rd"], ["gtRun", "GT 運転", "rd"], ["scrOn", "スクラム", "rd"]],
        rightTitle: "He・SCS 弁操作", rightPlate: "31-25",
        secValves: ["heIso", "bypIso", "heChg", "heDis", "tkHi", "tkLo", "purIn", "purOut", "scsIn", "scsOut"] },
      { name: "前置冷却器・空冷・VCS", short: "空冷・VCS", plate: "37-21", grp: "T", dialTitle: "空冷・VCS 計器", build: pCoolVcs, ma: [], seams: [430, 864],
        dials: [
          ["tci", "圧縮機入口", { max: 80, major: 20, minor: 4, div: 1, unit: "℃" }, "℃", 3, 1],
          ["qpc", "冷却器除熱", { max: 400, major: 100, minor: 5, div: 1, unit: "MW" }, "MW", 3],
          ["qvcs", "VCS 除熱", { max: 5, major: 1, minor: 5, div: 1, unit: "MW" }, "MW", 3, 2],
          ["mw", "電気出力", { max: 300, major: 50, minor: 5, div: 1, unit: "MW" }, "MW", 3]
        ],
        rec: { title: "空冷・VCS 記録計", plate: "37-29", series: [
          ["tci", "圧縮機入口", 0, 80, "#b8321f", "℃"], ["qpc", "冷却器除熱", 0, 400, "#27407e", "MW"],
          ["qvcs", "VCS 除熱", 0, 5, "#2f7a3e", "MW"], ["mw", "電気出力", 0, 300, "#8a5a14", "MW"]
        ] },
        valves: [["fanD1", "送風機-1 ダンパ"], ["fanD2", "送風機-2 ダンパ"], ["fanD3", "送風機-3 ダンパ"], ["fanD4", "送風機-4 ダンパ"], ["pcByp", "冷却器バイパス"], ["vcsD1", "VCS 吸気ダンパ"], ["vcsD2", "VCS 排気ダンパ"]],
        lamps: [["fnAll", "送風機 運転", "rd"], ["vcsOk", "VCS 開放", "gn"], ["vcsCl", "VCS 閉鎖警報", "rd"], ["tciHi", "入口温度高", "am"], ["tgTrip", "GT トリップ", "rd"]],
        rightTitle: "空冷・VCS ダンパ操作", rightPlate: "37-25",
        secValves: ["fanD1", "fanD2", "fanD3", "fanD4", "pcByp", "vcsD1", "vcsD2"] }
    ],
    values: function (st, sim, n) {
      var D = {}, Mm = {}, S = {}, V = {}, dial = {}, ind = {}, v = function (id) { return PPPipe.v(sim, id); }, k;
      dial.p = cl((st.p || 0) + n("p", 0.01, 3), 0, 9); D.p = dial.p.toFixed(2); Mm.p = cl(dial.p / 8, 0, 1);
      dial.to = cl((st.tCoreOut || 0) + n("to", 0.5, 3), 0, 1100); D.to = f0(dial.to);
      D.ti = f0(st.tCoreIn || 0);
      D.tg = D.tg2 = f0(st.tGraph || 0); D.tf = D.tf2 = f0(st.tFuel || 0);
      D.pw = cl((st.powerFrac || 0) * 100, 0, 150).toFixed(1);
      dial.fl = cl((st.flow || 0) + n("fl", 0.5, 2), 0, 550); D.fl = f0(dial.fl);
      dial.inv = cl((st.inv || 0) * 100, 0, 110); D.inv = f0(dial.inv); Mm.inv = cl(dial.inv / 100, 0, 1);
      D.tk = f0(cl((st.tank || 0) / 1.5 * 100, 0, 100));
      D.rpm = f0(st.rpm || 0);
      dial.mw = cl((st.elecMW || 0) + n("mw", 0.3, 2), 0, 320); D.mw = f0(dial.mw);
      D.byp = D.byp2 = f0(cl((st.bypass || 0) * 100, 0, 100));
      D.scsf = (st.scsFlow || 0).toFixed(1); D.qscs = (st.qScs || 0).toFixed(1);

      dial.tci = cl((st.tCompIn || 0) + n("tci", 0.1, 3), 0, 100); D.tci = dial.tci.toFixed(1);
      dial.qpc = cl((st.qPrecool || 0) + n("qpc", 0.5, 2), 0, 450); D.qpc = f0(dial.qpc);
      dial.qvcs = cl((st.vcsMW || 0), 0, 6); D.qvcs = dial.qvcs.toFixed(2);
      D.tto = f0(st.tTurbOut || 0); D.tco = f0(st.tCompOut || 0); D.trh = f0(st.tRecHotIn || 0); D.tamb = f0(st.tAmb || 20);

      V.heIso = v("heIso"); V.bypIso = v("bypIso"); V.heChg = v("heChg"); V.heDis = v("heDis");
      V.tkHi = v("tkHi"); V.tkLo = v("tkLo"); V.purIn = v("purIn"); V.purOut = v("purOut");
      V.scsIn = v("scsIn"); V.scsOut = v("scsOut"); V.pcByp = v("pcByp"); V.vcsD1 = v("vcsD1"); V.vcsD2 = v("vcsD2");
      S.scs = { on: !!st.scs && sim.pvPos("scsIn") > 0.1 && sim.pvPos("scsOut") > 0.1 };
      for (k = 0; k < 4; k++) {
        V["fanD" + (k + 1)] = v("fanD" + (k + 1));
        S["fn" + k] = { on: !!(st.fanOn && st.fanOn[k]) };
      }

      ind.heOp = sim.pvPos("heIso") > 0.95;
      ind.scsOp = sim.pvPos("scsIn") > 0.95 && sim.pvPos("scsOut") > 0.95;
      ind.scsBlk = (st.rpm || 0) > 300 || (st.p || 0) > 4.5 || !!(st.alarms && st.alarms.SCS_REVFLOW);
      ind.gtRun = !st.tgTripped && (st.rpm || 0) > 1000;
      ind.scrOn = !!st.scram;
      ind.fnAll = (st.precoolFans || 0) > 0;
      ind.vcsOk = sim.pvPos("vcsD1") > 0.8 && sim.pvPos("vcsD2") > 0.8;
      ind.vcsCl = !!(st.alarms && st.alarms.VCS_CLOSED);
      ind.tciHi = (st.tCompIn || 0) > 40;
      ind.tgTrip = !!st.tgTripped;
      return { d: D, m: Mm, s: S, v: V, dial: dial, ind: ind };
    }
  };
})();
