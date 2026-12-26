import re,sys
D=sys.argv[1]
# --- mimic.js: 容器の中の水位の棒(3号機の js/rpvlevel.js と同じ LED の棒と目盛) ---
p=D+'/mimic.js';s=open(p,encoding='utf8').read()
def sub(s,a,b):
    assert s.count(a)==1,(a[:70],s.count(a));return s.replace(a,b)
s=sub(s,"    // 横長の指示計: lo〜hi の目盛り。","""    // 水位の棒(3号機の原子炉水位 js/rpvlevel.js と同じ LED の素子・目盛)。x = 棒の左、y0 = 上の端、n = 素子の数、maj = 数字を書く値、red = [低い側, 高い側](この外で棒が赤)
    m.level = function (key, x, y0, n, lo, hi, maj, red, step) {
      var Pn = 2.90625, h = n * Pn, y = function (v) { return +(y0 + h - h * (v - lo) / (hi - lo)).toFixed(2); }, t = "", d = "", v;
      t += '<g data-mml="' + key + '" data-n="' + n + '" data-lo="' + lo + '" data-hi="' + hi + '" data-red="' + (red || []).join() + '"><rect x="' + x + '" y="' + y0 + '" width="8" height="' + h + '" fill="#1b2821"/><rect class="lv" x="' + x + '" y="' + (y0 + h) + '" width="8" height="0" fill="#86ffc8"/>';
      for (v = 1; v < n; v++) d += "M" + x + " " + (y0 + v * Pn).toFixed(2) + "h8";
      t += '<path d="' + d + '" stroke="#0b0e0b" stroke-width=".85"/></g>'; d = "M" + (x - 2) + " " + y0 + "V" + (y0 + h);
      for (v = lo; v <= hi + 1e-9; v += step) d += "M" + (x - 2) + " " + y(v) + "h-2.6";
      t += '<path d="' + d + '" fill="none" stroke="#e6e4d8" stroke-width=".7"/><path d="' + maj.map(function (q) { return "M" + (x - 2) + " " + y(q) + "h-5"; }).join("") + '" stroke="#e6e4d8" stroke-width="1.1"/>';
      maj.forEach(function (q) { t += '<text x="' + (x - 9) + '" y="' + (y(q) + 2.8) + '" font-size="7.6" text-anchor="end" fill="#e6e4d8" font-family="Power Panel Maru,Arial,sans-serif">' + q + "</text>"; });
      L.top += t;
    };
    // 横長の指示計: lo〜hi の目盛り。""")
s=sub(s,"      Object.keys(o.s || {}).forEach(function (k) {\n","""      Object.keys(o.l || {}).forEach(function (k) {
        (E.l[k] || []).forEach(function (e) {
          var n = +e.dataset.n, lo = +e.dataset.lo, hi = +e.dataset.hi, r = e.dataset.red.split(","), v = o.l[k], on = Math.round(n * Math.max(0, Math.min(1, (v - lo) / (hi - lo)))), b = e.querySelector(".lv"), f = e.firstChild, H1 = n * 2.90625;
          var c = r.length > 1 && (v <= +r[0] || v >= +r[1]) ? "#ff6a58" : "#86ffc8"; if (e._q === on + c) return; e._q = on + c;
          b.setAttribute("y", +f.getAttribute("y") + H1 - on * 2.90625); b.setAttribute("height", on * 2.90625); b.setAttribute("fill", c);
        });
      });
      Object.keys(o.s || {}).forEach(function (k) {
""")
s=sub(s,"E = { d: {}, m: {}, s: {}, v: {}, p: {} };","""E = { d: {}, m: {}, s: {}, v: {}, p: {}, l: {} };
      [].forEach.call(root.querySelectorAll("[data-mml]"), function (e) { (E.l[e.dataset.mml] = E.l[e.dataset.mml] || []).push(e); });""")
open(p,'w',encoding='utf8').write(s)
# --- pwr-sysdiag.js: 左の盤を引き直す ---
p=D+'/pwr-sysdiag.js';s=open(p,encoding='utf8').read()
a=s.index("  var SGX = [");b=s.index("    // 凡例\n")
new=r'''  var SGX = [236, 336, 436, 536];   // SG の左の端(幅 88)
  var MFX = [816, 906];

  function build() {
    var m = PPMimic(W, H, { seams: [664, 976] }), p = m.pipe, hop = m.hop, tag = m.tag, note = m.note, dig = m.dig;
    var hot = 312, cold = 456, riser = 224;
    function vessel(x, y, w, h, r, sw) { m.raw('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="' + (sw || 2) + '"/>'); }

    // ---------- 格納容器の枠(薄い破線) ----------
    m.raw('<rect x="14" y="22" width="638" height="500" fill="none" stroke="#767a70" stroke-width="1.5" stroke-dasharray="7 5"/>');
    note("格納容器 CV-1", 644, 28, "ra");

    // ---------- 主蒸気ヘッダ・給水ヘッダ ----------
    p([[SGX[0] + 56, 124], [800, 124], [800, 190]], C.steam, 7, false, [[0, 0.72], [1, 0.8]]);
    SGX.forEach(function (x) { p([[x + 56, 158], [x + 56, 124]], C.steam, 7, true); });
    p([[676, 626], [676, 141], [SGX[0] + 24, 141], [SGX[0] + 24, 158]], C.feed, 5, false, [[0, 0.45], [1, 0.1]]);
    SGX.slice(1).forEach(function (x) { p([[x + 24, 141], [x + 24, 158]], C.feed, 5); });
    SGX.forEach(function (x) { hop(x + 56, 141, "v", 7); });

    // ---------- 一次高温側(RV-1 → SG 4基)・加圧器サージ管・余熱除去の吸込 ----------
    p([[132, hot], [SGX[3] + 24, hot]], C.hot, 6, false, [[0, 0.155], [0, 0.58]]);
    SGX.forEach(function (x) { p([[x + 24, hot], [x + 24, 292]], C.hot, 6); });
    p([[171, 196], [171, hot]], C.hot, 5);

    // ---------- 一次低温側(SG 4基 → RCP 4台 → RV-1)・スプレイ管 ----------
    p([[SGX[3] + 64, cold], [riser, cold], [riser, 414], [132, 414]], C.cool, 6, false, [[0, 0.93], [2, 0.5]]);
    p([[riser, 414], [riser, 60], [196, 60]], C.cool, 4, true, [[0, 0.52]]);
    hop(riser, hot, "v", 4);
    m.valve("spr", riser, 96, "v", true, 7);
    tag("スプレイ弁", 236, 100);

    SGX.forEach(function (x, k) {
      var cx = x + 64;
      p([[cx, 292], [cx, cold]], C.cool, 6, true);
      hop(cx, hot, "v", 6);
      vessel(x, 156, 88, 140, 14);
      tag("SG-" + (k + 1), x + 44, 163, "eq ca");
      m.level("sg" + k, x + 48, 183, 16, 0, 150, [0, 50, 100, 150], [75, 135], 25);
      dig("sgl" + k, "%", x + 7, 238, 74, 3);
      dig("sgp" + k, "MPa", x + 7, 265, 74, 3, 2);
      m.pump(cx, 356, 13, "d");
      m.check(cx, 392, "v");
      tag("RCP-" + (k + 1), cx - 54, 342);
      m.lamp("rcp" + k, cx - 48, 358);
      dig("rf" + k, "%", cx - 66, 412, 56, 3);
    });

    // ---------- 原子炉容器 RV-1・CRDM ----------
    tag("CRDM", 24, 138);
    dig("rod", "step", 24, 153, 86, 3);
    m.raw('<path d="M60 184 V214 M78 184 V214 M96 184 V214 M50 184 H106" stroke="' + m.INK + '" stroke-width="2" fill="none"/>');
    vessel(24, 214, 108, 216, 18, 2.5);
    tag("RV-1", 78, 222, "eq ca");
    [["mwt", "MWt", 4, 0, "熱出力"], ["fuelT", "°C", 4, 0, "燃料温度"], ["boron", "ppm", 4, 0, "ホウ素"], ["xe", "", 3, 2, "Xe-135"]].forEach(function (r, i) {
      note(r[4], 34, 242 + i * 43);
      dig(r[0], r[1], 32, 254 + i * 43, 92, r[2], r[3]);
    });
    tag("高温側", 140, 322); dig("thot", "°C", 140, 337, 76, 4, 1);
    tag("低温側", 140, 366); dig("tcold", "°C", 140, 381, 76, 4, 1);
    tag("一次流量", 24, 442); dig("rcsf", "%", 24, 458, 66, 3);
    m.strip("rcsf", 100, 458, 92, "0", "130", "%", null, 50 / 130);

    // ---------- 加圧器 PZR-1 ----------
    vessel(146, 34, 50, 164, 22);
    tag("PZR-1", 171, 44, "ca");
    m.level("pzr", 174, 66, 27, 0, 100, [0, 50, 100], [15, 85], 10);
    m.raw('<path d="M159 168 L165 162 L171 168 L177 162 L183 168" fill="none" stroke="' + m.INK + '" stroke-width="1.6"/>');
    m.pilot("htr", 166.5, 178, "a");
    note("ヒータ", 140, 177, "ra");
    note("一次圧力", 240, 36); dig("pP", "MPa", 240, 48, 88, 4, 2);
    m.strip("pP", 240, 74, 88, "0", "20", "MPa", 16.9 / 20);
    note("加圧器水位", 340, 36); dig("pzrL", "%", 340, 48, 72, 3);

    // ---------- 蓄圧タンク ACC-1/2 ----------
    [424, 452].forEach(function (x) { p([[x, 484], [x, cold]], C.eccs, 4); m.raw('<circle cx="' + x + '" cy="488" r="11" fill="' + m.BG + '" stroke="' + m.INK + '" stroke-width="1.8"/>'); });
    tag("ACC-1/2", 438, 505, "ca");

    // ---------- CVCS: 低温側 → 抽出弁 → VCT → CHP → 低温側。ホウ酸・純水は CHP の吸込へ ----------
    tag("CVCS 化学体積制御", 150, 668, "sec");
    p([[312, cold], [312, 566]], C.boron, 4, false, [[0, 0.4]]);
    m.valve("ltd", 312, 540, "v", false, 7); note("抽出弁", 298, 535, "ra");
    m.box(281, 562, 62, 28, "#c8c5b5", 2); tag("VCT", 312, 570, "ca");
    p([[312, 590], [312, 640]], C.boron, 4);
    m.box(150, 562, 62, 28, "#c8c5b5", 2); tag("ホウ酸", 181, 570, "ca");
    m.box(150, 626, 62, 28, "#c8c5b5", 2); tag("純水", 181, 634, "ca");
    p([[212, 576], [262, 576], [262, 640]], C.boron, 4);
    m.valve("bor", 238, 576, "h", false, 7);
    p([[212, 640], [388, 640], [388, cold]], C.boron, 4, false, [[1, 0.62]]);
    m.valve("dil", 238, 640, "h", false, 7);
    m.pump(350, 640, 11, "r"); tag("CHP", 350, 614, "ca"); m.lamp("chp", 338, 656);

    // ---------- 余熱除去: 高温側 → RHP → RHX → 低温側。安全注入: RWST → SIP → 低温側 ----------
    tag("安全注入・余熱除去", 424, 668, "sec");
    p([[SGX[3] + 27, hot], [636, hot], [636, 576], [520, 576], [520, cold]], C.eccs, 4, false, [[1, 0.6], [3, 0.55]]);
    m.pump(608, 576, 11, "l"); tag("RHP", 608, 550, "ca"); m.lamp("rhp", 596, 592);
    m.box(530, 562, 56, 28, "#c8c5b5", 2); tag("RHX", 558, 570, "ca");
    m.box(590, 626, 58, 28, "#c8c5b5", 2); tag("RWST", 619, 634, "ca");
    p([[590, 640], [480, 640], [480, cold]], C.eccs, 4, false, [[1, 0.62]]);
    m.pump(560, 640, 11, "l"); tag("SIP", 560, 614, "ca"); m.lamp("sip", 548, 656); m.check(516, 640, "l");

'''
s=s[:a]+new+s[b:]
s=sub(s,'M786 212 H1092','M792 212 H1092')
# 中央の盤: 抽気をタービンからつなぐ、TG-1 の窓を空いた所へ
s=sub(s,'''    p([[766, 120], [766, 304], [796, 304]], C.steam, 5, false, [[0, 0.72]]);''','''    p([[766, 124], [766, 304], [796, 304]], C.steam, 5, false, [[0, 0.68]]);''')
s=sub(s,'''m.valve("msiv", 718, 120, "h"); tag("隔離弁", 718, 94, "ca");''','''m.valve("msiv", 718, 124, "h"); tag("隔離弁", 718, 98, "ca");''')
s=sub(s,'''tag("TG-1", 772, 258); dig("rpm", "rpm", 808, 254, 78, 4);''','''tag("TG-1", 888, 112); dig("rpm", "rpm", 888, 127, 80, 4);''')
s=sub(s,'''    p([[850, 374], [850, 396]], C.steam, 4); m.arrow(850, 368, "d", C.steam); note("抽気", 858, 372);''','''    p([[824, 226], [824, 268], [782, 268], [782, 382], [814, 382], [814, 398]], C.steam, 4, true, [[2, 0.7]]); hop(782, 304, "v", 4); note("抽気", 790, 366);''')
s=sub(s,'''note("取水", 1254, 350, "ra");''','''note("取水", 1254, 352, "ra");''')
s=sub(s,"p([[1252, 344], [1116, 344]]","p([[1262, 344], [1116, 344]]")
s=sub(s,'''"抽出弁": "LETDOWN",''','''"抽出弁": "LETDOWN", "純水": "PMW",''')
s=sub(s,'''    M.set({ d: D, m: Mm, s: S, v: V, p: P });''','''    var Lv = { pzr: st.pressurizerLevelFrac * 100 }; for (k = 0; k < 4; k++) Lv["sg" + k] = +D["sgl" + k];
    M.set({ d: D, m: Mm, s: S, v: V, p: P, l: Lv });''')
s=s.replace('    Mm.pzrL = cl(st.pressurizerLevelFrac, 0, 1);\n','')
open(p,'w',encoding='utf8').write(s)
