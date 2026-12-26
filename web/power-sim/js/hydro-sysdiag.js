/* 10号機(奥多々良木型 揚水式水力発電所 1,932 MW)の系統図。1号機 RBMK-1000 と同じ配管の盤(js/mimic.js)で描く。
 * 左の盤 = 上池(上部ダム)・下池(下部ダム)・取水/放水ゲート、
 * 中 = 水圧鉄管(発電/揚水の可逆流路表示灯)・入口弁・ガイドベーン・ポンプ水車 3条×2台(6台)・放水路、
 * 右 = 発電電動機(GM)・主変圧器・遮断器・500kV母線・送電系統の単線結線図と運転諸元。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 1264, H = 686;
  var C = PPMimic.C;

  var EN = {
    "上部・下部調整池": "UPPER / LOWER RESERVOIRS",
    "水圧鉄管・地下発電所": "PENSTOCK / POWERHOUSE",
    "発電電動機・500kV 送電系統": "GEN-MOTORS / 500kV BUS",
    "上池 81-11": "UPPER RES 81-11", "上部ダム": "UPPER DAM",
    "上池水位": "UPPER LEVEL", "貯水率": "STORAGE %", "有効貯水量": "STORAGE VOL",
    "取水ゲート": "INTAKE GATE",
    "下池 81-12": "LOWER RES 81-12", "下部ダム": "LOWER DAM",
    "下池水位": "LOWER LEVEL", "放水ゲート": "TAILRACE GATE",
    "水圧鉄管": "PENSTOCK", "放水路": "TAILRACE", "放水路 81-32": "TAILRACE 81-32",
    "500kV 母線": "500kV BUS", "発電方向": "GEN FLOW", "揚水方向": "PUMP FLOW",
    "鉄管圧力": "PENSTOCK P", "有効落差": "NET HEAD", "総落差": "GROSS HEAD",
    "水撃サージ": "SURGE HEAD", "損失落差": "HEAD LOSS", "全流量": "TOTAL FLOW",
    "発電": "GEN", "揚水": "PUMP", "放水": "DISCH",
    "地下発電所 81-31": "POWERHOUSE 81-31", "入口弁": "INLET V", "孤立": "ISOL",
    "主変圧器": "MAIN XFMR", "送電 81-41": "GRID 81-41",
    "合計出力": "TOTAL MW", "出力指令": "DEMAND", "回転速度": "SPEED",
    "総合効率": "EFFICIENCY", "脈動指標": "PULSATION", "キャビ余裕": "CAV MARGIN", "運転台数": "UNITS"
  };
  if (typeof I18N !== "undefined") {
    Object.keys(EN).forEach(function (k) {
      if (I18N[k] == null) I18N[k] = EN[k];
      if (typeof I18N_REV !== "undefined" && I18N_REV[EN[k]] == null) I18N_REV[EN[k]] = k;
    });
  }

  var UY = [224, 368, 512];
  var SER = ["No.1-2", "No.3-4", "No.5-6"];
  var GMN = ["GM 1-2", "GM 3-4", "GM 5-6"];

  function build() {
    var m = PPMimic(W, H, { seams: [396, 868] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;

    // ---------- 左盤: 上部調整池・下部調整池 ----------
    tag("上部・下部調整池", 8, 1, "sec");

    // 上池(上部ダム)
    m.box(22, 42, 286, 200, "#c8c5b5", 2.5);
    tag("上池 81-11", 32, 50, "eq"); note("上部ダム", 298, 54, "ra");
    note("上池水位", 34, 80); dig("upM", "m", 34, 94, 86, 3, 1); m.strip("upM", 132, 94, 164, "0", "28", "m", 27.15 / 28, 0.84 / 28);
    note("貯水率", 34, 134); dig("upPct", "%", 34, 148, 86, 3, 1); m.strip("upPct", 132, 148, 164, "0", "100", "%", 0.97, 0.03);
    note("有効貯水量", 34, 188); dig("store", "Mm³", 34, 202, 114, 4, 2);

    // 下池(下部ダム)
    m.box(22, 382, 286, 174, "#c8c5b5", 2.5);
    tag("下池 81-12", 32, 390, "eq"); note("下部ダム", 298, 394, "ra");
    note("下池水位", 34, 422); dig("loM", "m", 34, 436, 86, 3, 1); m.strip("loM", 132, 436, 164, "0", "26", "m", 25.24 / 26, 0.78 / 26);
    note("貯水率", 34, 476); dig("loPct", "%", 34, 490, 86, 3, 1); m.strip("loPct", 132, 490, 164, "0", "100", "%");

    // 凡例
    [
      ["水圧鉄管", C.water], ["放水路", C.cw], ["500kV 母線", m.INK]
    ].forEach(function (r, i) {
      var y = 584 + i * 24;
      m.raw('<path d="M24 ' + y + ' H54" stroke="' + r[1] + '" stroke-width="6"/>');
      note(r[0], 62, y - 5);
    });
    m.raw('<rect x="206" y="578" width="12" height="12" fill="#151715" stroke="#4a4e49" stroke-width="1.2"/><polygon points="209,581 215,584 209,587" fill="#ffaa26"/>');
    note("発電方向", 226, 579);
    m.raw('<rect x="206" y="602" width="12" height="12" fill="#151715" stroke="#4a4e49" stroke-width="1.2"/><polygon points="215,605 209,608 215,611" fill="#4fc3ff"/>');
    note("揚水方向", 226, 603);

    // ---------- 中央盤: 水圧鉄管・地下発電所(3条×2台)・放水路 ----------
    tag("水圧鉄管・地下発電所", 404, 1, "sec");

    // 鉄管・落差・流量計器帯(上部)
    tag("鉄管圧力", 410, 32); dig("prP", "MPa", 410, 48, 86, 3, 2); m.strip("prP", 410, 74, 108, "0", "8", "MPa", 5.0 / 8);
    tag("有効落差", 536, 32); dig("netH", "m", 536, 48, 86, 4, 1); note("総落差", 536, 76); dig("grsH", "m", 536, 88, 86, 4, 1);
    tag("水撃サージ", 640, 32); dig("srg", "m", 640, 48, 86, 4, 1); note("損失落差", 640, 76); dig("losH", "m", 640, 88, 86, 4, 1);
    tag("全流量", 744, 32); dig("qTot", "m³/s", 744, 48, 108, 4); m.strip("qTot", 744, 74, 108, "-600", "+650", "m³/s");

    // 地下発電所の区画(薄い破線)
    m.raw('<rect x="564" y="144" width="292" height="444" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("地下発電所 81-31", 848, 148, "ra");

    // 水圧鉄管(上池取水 → 縦マニホールド → 3条分岐。末端は分岐管幅7に揃えて段差なし)
    p([[308, 152], [544, 152], [544, UY[2] - 1]], C.water, 9, true);
    m.valve("ig", 352, 152, "h", false, 9); tag("取水ゲート", 392, 124, "ra");
    // 可逆流れ方向表示灯(水圧鉄管)
    m.dirLamp("gen1", 446, 152, "r", "a"); note("発電", 446, 168, "ca");
    m.dirLamp("pmp1", 482, 152, "l", "b"); note("揚水", 482, 168, "ca");

    // 放水路コレクタ(3条合流 → 下池。上下端は分岐管幅6に揃えて段差なし)
    p([[488, UY[0] + 55], [488, UY[2] + 53]], C.cw, 8);
    p([[488, 492], [308, 492]], C.cw, 8);
    m.valve("tg", 352, 492, "h", false, 9); tag("放水ゲート", 392, 464, "ra");
    m.dirLamp("gen2", 422, 492, "l", "a"); note("放水", 422, 508, "ca");
    m.dirLamp("pmp2", 456, 492, "r", "b"); note("揚水", 456, 508, "ca");
    tag("放水路 81-32", 498, 602);

    // 3 系列(No.1-2 / No.3-4 / No.5-6) ポンプ水車 + 発電電動機 + 単線結線
    var blades = "";
    for (var b = 0; b < 6; b++) {
      var a0 = b * Math.PI / 3, a1 = a0 + 0.32, a2 = a0 + 0.62;
      blades += "M" + (Math.cos(a0) * 5).toFixed(1) + " " + (Math.sin(a0) * 5).toFixed(1)
        + " Q" + (Math.cos(a1) * 10.5).toFixed(1) + " " + (Math.sin(a1) * 10.5).toFixed(1)
        + " " + (Math.cos(a2) * 14.2).toFixed(1) + " " + (Math.sin(a2) * 14.2).toFixed(1) + " ";
    }
    UY.forEach(function (y, i) {
      // 水圧鉄管分岐 → 入口弁 → ガイドベーン → ポンプ水車
      p([[544, y], [748, y]], C.water, 7);
      m.valve("iv" + i, 596, y, "h", false, 9);
      m.valve("gv" + i, 666, y, "h", true, 9);
      if (i === 0) { note("入口弁", 596, y - 24, "ca"); note("GV", 666, y - 36, "ca"); }

      // 放水路分岐(水車吸出し管 → 縦コレクタ)
      p([[748, y + 20], [748, y + 54], [488, y + 54]], C.cw, 6);
      if (i < 2) hop(544, y + 54, "v", 9);

      // 主軸(ポンプ水車 ↔ 発電電動機)
      m.raw('<path d="M768 ' + y + ' H916" stroke="' + m.INK + '" stroke-width="3"/>');

      // ポンプ水車(6枚羽根フランシスランナ＋渦巻ケーシングの対称模式記号)
      m.raw('<g transform="translate(748 ' + y + ')">'
        + '<circle r="20.5" fill="#c8c5b5" stroke="' + m.INK + '" stroke-width="2.2"/>'
        + '<circle r="14.5" fill="' + m.TURB + '" stroke="' + m.INK + '" stroke-width="1.2"/>'
        + '<path d="' + blades + '" fill="none" stroke="' + m.INK + '" stroke-width="1.6" stroke-linecap="round"/>'
        + '<circle r="4.8" fill="' + m.INK + '"/><circle r="1.5" fill="' + m.BG + '"/></g>');
      tag(SER[i], 748, y - 42, "eq ca");
      m.lamp("pt" + i, 784, y - 34);
      m.pilot("isol" + i, 818, y - 34, "a"); note("孤立", 830, y - 35);

      // 各条流量・GV開度
      dig("q" + i, "m³/s", 568, y + 18, 92, 4);
      dig("gvp" + i, "%", 668, y + 18, 56, 3);

      // ---------- 右盤側: 発電電動機 → 主変圧器 → 遮断器 → 500kV 母線 ----------
      p([[988, y], [1166, y]], m.INK, 2.5);
      m.box(916, y - 24, 72, 48, null, 2.5);
      tag(GMN[i], 952, y - 20, "ca");
      dig("un" + i, "", 934, y - 4, 36, 1);
      dig("p" + i, "MW", 904, y + 32, 96, 4);

      m.xfmr(1042, y, 10, "h");
      if (i === 0) note("主変圧器", 1042, y - 24, "ca");

      m.box(1100, y - 8, 16, 16, "#151715", 1.5);
      m.lamp("cb" + i, 1094, y - 26);
      note("CB-" + (i + 1), 1108, y + 14, "ca");
    });

    // ---------- 右盤: 500kV 母線・送電・発電所諸元 ----------
    tag("発電電動機・500kV 送電系統", 876, 1, "sec");

    // 500kV 母線 & 送電線
    p([[1166, 134], [1166, UY[2] + 18]], m.INK, 4);
    p([[1166, 134], [1166, 80], [1248, 80]], m.INK, 2.5);
    m.arrow(1256, 80, "r", m.INK);
    m.box(1158, 98, 16, 16, "#151715", 1.5);
    m.lamp("mcb", 1180, 100);
    tag("送電 81-41", 1250, 52, "ra");
    tag("500kV 母線", 1178, 148);

    // 発電所計器(右上)
    tag("合計出力", 884, 32); dig("pTot", "MW", 884, 48, 104, 5);
    tag("出力指令", 1000, 32); dig("dem", "MW", 1000, 48, 100, 4);
    tag("回転速度", 884, 84); dig("rpm", "rpm", 884, 100, 88, 3); m.strip("rpm", 982, 100, 132, "0", "600", "min⁻¹", 403.2 / 600);

    // 発電所性能(右下)
    tag("総合効率", 884, 594); dig("eta", "%", 884, 610, 78, 3, 1);
    tag("脈動指標", 974, 594); dig("puls", "%", 974, 610, 62, 3); m.strip("puls", 974, 638, 130, "0", "100", "%", 0.5);
    tag("キャビ余裕", 1118, 594); dig("cav", "", 1118, 610, 68, 3, 2);
    tag("運転台数", 1198, 594); dig("uAll", "", 1198, 610, 48, 1);

    return m;
  }

  var M = null, host = null, inner = null, N = PPMimic.Noise();
  function fit() {
    if (!host || !inner) return;
    var cw = host.clientWidth, ch = host.clientHeight;
    if (!cw || !ch) return;
    var k = Math.min(cw / W, ch / H);
    inner.style.transform = "translate(" + Math.max(0, (cw - W * k) / 2).toFixed(1) + "px," + Math.max(0, (ch - H * k) / 2).toFixed(1) + "px) scale(" + k.toFixed(4) + ")";
  }
  function mount() {
    host = document.getElementById("diaWrap");
    if (!host) return;
    host.classList.add("mm-wrap");
    host.innerHTML = '<div class="mm" id="hydroMimic"></div>';
    inner = host.firstChild;
    M = build();
    inner.innerHTML = M.html();
    M.bind(inner);
    if (typeof _walk === "function" && typeof LANG !== "undefined" && LANG !== "ja") _walk(inner);
    fit();
    if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
    else addEventListener("resize", fit);
  }
  function f0(v) { return String(Math.round(v)); }
  function fd(v, d) { return (Math.abs(v) < Math.pow(10, -d) / 2 ? 0 : v).toFixed(d); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function update(s, info) {
    if (!M || !s) return;
    N.step(s.t || 0);
    var n = N.n, D = {}, Mm = {}, S = {}, V = {}, P = {};
    var plant = (info && info.plant) || { upperAreaM2: 620686, lowerAreaM2: 668553, ratedSpeedRpm: 360 };
    var pTot = s.mode === "pump" ? -s.pumpInputMW : s.grossMW;
    var upM = s.upperVolumeM3 / plant.upperAreaM2;
    var loM = s.lowerVolumeM3 / plant.lowerAreaM2;
    var press = (info && info.press != null) ? info.press : (998.2 * 9.80665 * Math.max(0, s.netHeadM + s.surgeHeadM) / 1e6);
    var store = s.upperVolumeM3 / 1e6;
    var eff = (s.mode === "pump" ? s.turbineEta : s.plantEfficiency) * 100;
    var puls = (s.roughZoneIndex || 0) * 100;
    var dem = (info && info.demand != null) ? info.demand : 0;

    D.upM = fd(cl(upM, 0, 35), 1); Mm.upM = cl(upM / 28, 0, 1);
    D.upPct = fd(cl(s.upperLevelFrac * 100, 0, 100), 1); Mm.upPct = cl(s.upperLevelFrac, 0, 1);
    D.store = fd(cl(store, 0, 99.99), 2);
    D.loM = fd(cl(loM, 0, 35), 1); Mm.loM = cl(loM / 26, 0, 1);
    D.loPct = fd(cl(s.lowerLevelFrac * 100, 0, 100), 1); Mm.loPct = cl(s.lowerLevelFrac, 0, 1);

    V.ig = true; V.tg = true;

    D.prP = fd(cl(press, 0, 10), 2); Mm.prP = cl(press / 8, 0, 1);
    D.netH = fd(cl(s.netHeadM, 0, 500), 1);
    D.grsH = fd(cl(s.grossHeadM, 0, 500), 1);
    D.srg = (s.surgeHeadM > 0.05 ? "+" : "") + fd(cl(s.surgeHeadM, -200, 300), 1);
    D.losH = fd(cl(s.headLossM, 0, 100), 1);
    D.qTot = f0(cl(s.flowM3s, -700, 700));
    Mm.qTot = cl((s.flowM3s + 600) / 1250, 0, 1);

    var isGen = s.mode === "generate" && s.flowM3s > 1;
    var isPump = s.mode === "pump" && s.flowM3s < -1;
    P.gen1 = isGen; P.gen2 = isGen;
    P.pmp1 = isPump; P.pmp2 = isPump;

    var activeMode = s.mode !== "standby";
    var coasting = s.mode === "standby" && s.speedRpm > (plant.ratedSpeedRpm || 360) * 0.05;
    for (var i = 0; i < 3; i++) {
      var ni = (s.unitRun[i * 2] ? 1 : 0) + (s.unitRun[i * 2 + 1] ? 1 : 0);
      var run = activeMode && ni > 0;
      var share = run ? s.unitShare[i * 2] + s.unitShare[i * 2 + 1] : 0;
      var Pi = pTot * share;
      var Qi = s.flowM3s * share;
      var gvi = run ? (s.guideVane * 100) : 0;
      var qShow = run && Math.abs(Qi) > 1 ? Qi * (1 + n("q" + i, 0.005, 3)) : 0;
      var pShow = run && Math.abs(Pi) > 1 ? Pi * (1 + n("p" + i, 0.004, 3)) : 0;
      V["iv" + i] = s.valvePos[i] > 0.5;
      V["gv" + i] = { pos: run ? cl(s.guideVane, 0, 1) : 0 };
      S["pt" + i] = { on: run, blink: coasting };
      P["isol" + i] = !!(s.isolated && ni > 0);
      S["cb" + i] = !!(run && s.synchronized && !s.isolated);
      D["q" + i] = f0(cl(qShow, -400, 400));
      D["gvp" + i] = f0(cl(gvi, 0, 100));
      D["un" + i] = f0(ni);
      D["p" + i] = f0(cl(pShow, -800, 800));
    }

    S.mcb = !!(activeMode && s.synchronized && !s.isolated);
    D.pTot = f0(cl(pTot, -2500, 2500));
    D.dem = f0(cl(dem, 0, 2500));
    D.rpm = f0(cl(s.speedRpm, 0, 700)); Mm.rpm = cl(s.speedRpm / 600, 0, 1);
    D.eta = fd(cl(eff, 0, 100), 1);
    D.puls = f0(cl(puls, 0, 100)); Mm.puls = cl(puls / 100, 0, 1);
    D.cav = fd(cl((s.cavitation && s.cavitation.margin) || 0, 0, 9.99), 2);
    D.uAll = f0(cl(activeMode ? s.unitsOnline : 0, 0, 6));

    M.set({ d: D, m: Mm, s: S, v: V, p: P });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
  window.HydroSysDiag = { update: update, fit: fit, W: W, H: H, mimic: function () { return M; } };
})();
