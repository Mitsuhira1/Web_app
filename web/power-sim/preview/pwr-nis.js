/* 2号機 PWR: 核計装(NIS)の画面。Westinghouse 4 ループ型の炉外核計装にならう
 * (NRC Westinghouse Technology Manual 9.1「Excore Nuclear Instrumentation」)。
 *   線源領域 N31・N32(BF3 比例計数管、cps、1E0〜1E6)
 *   中間領域 N35・N36(補償型電離箱、A、1E-11〜1E-3)
 *   出力領域 N41〜N44(非補償型電離箱、%、0〜120)
 *   起動率(SUR、dpm)は線源・中間の各チャンネル。許可信号 P-6(中間領域 1E-10 A 以上)・P-10(出力領域 10% 以上 2/4)・C-2(出力領域 103% 以上で引抜阻止。engine-pwr.js の commandRods)。
 * 値はすべて engine-pwr.js の中性子束 n(定格比)から作る。線源領域の高電圧は、P-6 の上で運転員が「阻止」を押すと切れ、P-6 の下へ戻ると自動で入る(実機と同じ)。
 * 2026-12-13 ユーザーの指示「本物の盤面を使って、完全な見本を作成」(1号機以外は要素が少ない、の改良)。 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var LN10 = Math.LN10;
  // 校正: 線源領域 n×4E11 cps(低温停止の未臨界で数百 cps)、中間領域 n×8E-4 A(定格で 8E-4 A)
  var SR_K = [4e11, 4.6e11], IR_K = [8e-4, 7.2e-4], PR_OFS = [0.2, -0.3, 0.1, -0.1];
  var SR_MIN = 0, SR_MAX = 6, IR_MIN = -11, IR_MAX = -3, P6_A = 1e-10, P10 = 10, C2 = 103;
  var box = $("nisTab");
  if (!box) return;

  // 対数の帯: 刻みは共通の edgemeter.js が描く(.logbar-wrap の下の .logsc の数で大目盛)。数字は帯の下の目盛板に 10ⁿ で書く
  function logTicks(lo, hi) {
    var s = "";
    for (var e = lo; e <= hi; e++) s += "<span>" + (e === 0 ? "1" : "10<sup>" + String(e).replace("-", "−") + "</sup>") + "</span>";
    return { log: s };
  }
  function linTicks(max, step) {
    var s = "";
    for (var v = 0; v <= max; v += step) s += '<span class="tk" style="left:' + (v / max * 100) + '%">' + v + "</span>";
    return s;
  }
  function strip(id, tag, lab, ticks, rz) {
    var lg = typeof ticks === "object";
    return '<div class="strip nstrip"><span class="tg">' + tag + '</span><span class="lb" style="color:#111312">' + lab + '</span><div class="scwrap' + (lg ? " logbar-wrap" : "") + '"><div class="scale">' +
      (rz ? '<div class="rz" style="left:' + rz[0] + '%;width:' + (rz[1] - rz[0]) + '%"></div>' : "") +
      (lg ? "" : ticks) + '<div class="ptr" id="' + id + 'P"></div></div>' + (lg ? '<div class="logsc">' + ticks.log + "</div>" : "") +
      '</div><div class="dwin num" id="' + id + 'W">---</div></div>';
  }
  function sur(id, lab) { return '<div><div class="lbl" style="color:#111312">' + lab + '</div><div class="dwin num" id="' + id + '">0.00<small>dpm</small></div></div>'; }

  box.innerHTML =
    '<div id="nisCols">' +
    // 線源領域
    '<div class="panel"><div class="phead"><span class="t">線源領域</span><span class="tagno">13-11</span></div>' +
    strip("nSR1", "N31", "線源 N31", logTicks(SR_MIN, SR_MAX)) + strip("nSR2", "N32", "線源 N32", logTicks(SR_MIN, SR_MAX)) +
    '<div class="nsur">' + sur("nSRs1", "起動率 N31") + sur("nSRs2", "起動率 N32") + "</div>" +
    '<div class="nctl pps-cells"><div style="display:grid;grid-template-columns:44px 12px 1fr 1fr;gap:2px;align-items:center"><span style="font-size:10px;font-weight:700;color:#111312;white-space:nowrap">線源 高電圧</span><span class="lamp" id="nHvLamp"></span><button id="nSrBlk">阻止</button><button id="nSrRst">復帰</button></div></div></div>' +
    // 中間領域
    '<div class="panel"><div class="phead"><span class="t">中間領域</span><span class="tagno">13-21</span></div>' +
    strip("nIR1", "N35", "中間 N35", logTicks(IR_MIN, IR_MAX)) + strip("nIR2", "N36", "中間 N36", logTicks(IR_MIN, IR_MAX)) +
    '<div class="nsur">' + sur("nIRs1", "起動率 N35") + sur("nIRs2", "起動率 N36") + "</div></div>" +
    // 出力領域
    '<div class="panel"><div class="phead"><span class="t">出力領域</span><span class="tagno">13-31</span></div>' +
    strip("nPR1", "N41", "出力 N41", linTicks(120, 20), [109 / 1.2, 100]) + strip("nPR2", "N42", "出力 N42", linTicks(120, 20), [109 / 1.2, 100]) +
    strip("nPR3", "N43", "出力 N43", linTicks(120, 20), [109 / 1.2, 100]) + strip("nPR4", "N44", "出力 N44", linTicks(120, 20), [109 / 1.2, 100]) + "</div>" +
    "</div>" +
    '<div id="nisLow">' +
    '<div class="panel" id="nisPerm"><div class="phead"><span class="t">許可信号</span><span class="tagno">13-41</span></div>' +
    '<div class="indp"><span class="ind sq" data-lens="wh" id="nP6">P-6</span><span class="ind sq" data-lens="wh" id="nP10">P-10</span><span class="ind sq" data-lens="am" id="nC2">C-2 引抜 阻止</span><span class="ind sq" data-lens="am" id="nHvOff">線源 高電圧 切</span></div></div>' +
    '<div class="panel" id="nisRecP"><div class="phead"><span class="t">記録計</span><span class="tagno">13-51</span></div>' +
    '<canvas id="nisRec" width="900" height="300"></canvas>' +
    '<div class="nleg"><span style="color:#2456a8">■ 線源 N31 cps</span><span style="color:#c22e1f">■ 中間 N35 A</span><span style="color:#3d7a3a">■ 出力 N41 %</span></div></div>' +
    "</div>";

  var css = document.createElement("style");
  css.textContent =
    "#nisTab{display:none;flex-direction:column;height:724px;padding:6px;box-sizing:border-box}" +
    "#nisCols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;align-items:stretch}" +
    "#nisTab .logbar-wrap .logsc{display:flex;justify-content:space-between;margin:1px -6px 0;font-size:9px;line-height:10px;color:#1b1e1b;font-family:monospace}" +
    "#nisTab .logbar-wrap .logsc span{width:12px;text-align:center}" +
    "#nisTab .logsc sup{font-size:7px;vertical-align:3px}" +
    "#nisTab .nstrip{grid-template-columns:34px 74px 1fr 104px;margin-bottom:6px}" +
    "html[lang] #nisTab .nstrip{grid-template-columns:34px 94px 1fr 104px}" +
    
    "#nisTab .lbl,#nisTab .strip .lb{color:#111312 !important}" +
    "#nisTab .nsur{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}" +
    "#nisTab .nctl{margin-top:8px}" +
    "#nisLow{display:grid;grid-template-columns:max-content 1fr;gap:6px;margin-top:6px;flex:1 1 0;min-height:0}" +
    "#nisPerm .indp{display:grid;grid-template-columns:40px 40px;gap:8px;padding:6px 4px}" +
    "#nisRecP{display:flex;flex-direction:column}" +
    "#nisRec{flex:1 1 0;min-height:0;width:100%;background:#ddd6bd;border:1px solid #3a3a30;display:block}" +
    "#nisTab .nleg{display:flex;gap:12px;font-size:10px;margin-top:2px}";
  document.head.appendChild(css);

  var srBlocked = false, prev = null, surF = [0, 0, 0, 0], hist = [], lastHist = -1e9;
  var jit = { sr: [1, 1], pr: [0, 0, 0, 0] };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function fmtE(v, d) { if (!(v > 0)) return "---"; var e = Math.floor(Math.log10(v)), m = v / Math.pow(10, e); if (m >= 9.995) { m /= 10; e++; } return m.toFixed(d) + "E" + (e < 0 ? "−" : "+") + String(Math.abs(e)).padStart(2, "0"); }
  function setPtr(id, f) { var p = $(id + "P"); if (p) p.style.left = "calc(" + clamp(f, 0, 1) * 100 + "% - 1px)"; }
  function setWin(id, html) { var w = $(id); if (w && w._h !== html) { w._h = html; w.innerHTML = html; } }
  function lamp(id, on) { var e = $(id); if (e) e.classList.toggle("on", !!on); }

  var btnB = $("nSrBlk"), btnR = $("nSrRst"), p6 = false;
  btnB.addEventListener("click", function () { if (p6) srBlocked = true; });
  btnR.addEventListener("click", function () { srBlocked = false; });

  function vals(st) {
    var n = Math.max(st.powerFrac, 1e-12);
    var sr = [0, 1].map(function (i) { return srBlocked ? 0 : Math.min(n * SR_K[i] * jit.sr[i], 1e6); });
    var ir = [0, 1].map(function (i) { return n * IR_K[i]; });
    var pr = [0, 1, 2, 3].map(function (i) { return Math.max(0, n * 100 + PR_OFS[i] + jit.pr[i]); });
    return { n: n, sr: sr, ir: ir, pr: pr };
  }

  function update(st) {
    // 計数の揺らぎ(線源領域は計数の統計、出力領域は小さな雑音)。ゆっくり変える
    var cps = Math.max(st.powerFrac * SR_K[0], 1);
    jit.sr = jit.sr.map(function (j) { return j + ((1 + (Math.random() * 2 - 1) * 2 / Math.sqrt(cps)) - j) * 0.08; });
    jit.pr = jit.pr.map(function (j) { return j + ((Math.random() * 2 - 1) * 0.04 - j) * 0.08; });
    var v = vals(st);
    p6 = v.ir[0] >= P6_A || v.ir[1] >= P6_A;
    if (!p6) srBlocked = false;                       // P-6 の下へ戻ると線源領域は自動で復帰
    var p10 = v.pr.filter(function (x) { return x >= P10; }).length >= 2;
    var c2 = v.pr.some(function (x) { return x >= C2; });
    // 起動率: 各チャンネルの log の変化(時定数 3 秒でならす)
    if (prev && st.t > prev.t) {
      var dt = st.t - prev.t, a = 1 - Math.exp(-dt / 3);
      var ch = [prev.sr[0] > 0 && v.sr[0] > 0 ? Math.log(v.sr[0] / prev.sr[0]) : 0, prev.sr[1] > 0 && v.sr[1] > 0 ? Math.log(v.sr[1] / prev.sr[1]) : 0,
        Math.log(v.ir[0] / prev.ir[0]), Math.log(v.ir[1] / prev.ir[1])];
      ch.forEach(function (d, i) { surF[i] += (d / dt * 60 / LN10 - surF[i]) * a; });
      if (srBlocked) surF[0] = surF[1] = 0;
    }
    if (!prev || st.t >= prev.t) prev = { t: st.t, sr: v.sr, ir: v.ir };
    else { prev = { t: st.t, sr: v.sr, ir: v.ir }; surF = [0, 0, 0, 0]; hist = []; }   // 初期条件を読み直した

    if (st.t - lastHist >= 2 || st.t < lastHist) { lastHist = st.t; hist.push({ sr: v.sr[0], ir: v.ir[0], pr: v.pr[0] }); if (hist.length > 300) hist.shift(); }
    if (box.style.display === "none") return;

    [0, 1].forEach(function (i) {
      var s = v.sr[i];
      setPtr("nSR" + (i + 1), s > 0 ? (Math.log10(Math.max(s, 1)) - SR_MIN) / (SR_MAX - SR_MIN) : 0);
      setWin("nSR" + (i + 1) + "W", (srBlocked ? "---" : fmtE(Math.max(s, 1), 2)) + "<small>cps</small>");
      setPtr("nIR" + (i + 1), (Math.log10(v.ir[i]) - IR_MIN) / (IR_MAX - IR_MIN));
      setWin("nIR" + (i + 1) + "W", fmtE(Math.max(v.ir[i], 1e-11), 2) + "<small>A</small>");
      setWin("nSRs" + (i + 1), (srBlocked ? "-.--" : clamp(surF[i], -1, 5).toFixed(2)) + "<small>dpm</small>");
      setWin("nIRs" + (i + 1), clamp(surF[2 + i], -1, 5).toFixed(2) + "<small>dpm</small>");
    });
    v.pr.forEach(function (x, i) { setPtr("nPR" + (i + 1), x / 120); setWin("nPR" + (i + 1) + "W", clamp(x, 0, 199.9).toFixed(1) + "<small>%</small>"); });
    lamp("nP6", p6); lamp("nP10", p10); lamp("nC2", c2); lamp("nHvOff", srBlocked);
    // 阻止中は「阻止」、そうでない時は「復帰」のボタンが光る(js/panel-std.js がランプの点き方を写す)。P-6 未満では押しても阻止にならない
    var hv = $("nHvLamp"); if (hv) hv.className = "lamp" + (srBlocked ? " g" : "");
    drawRec();
  }

  function drawRec() {
    var cv = $("nisRec"), r = cv.getBoundingClientRect();
    var W = Math.max(100, Math.round(r.width)), H = Math.max(60, Math.round(r.height));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var c = cv.getContext("2d");
    c.fillStyle = "#ddd6bd"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(90,80,50,.35)"; c.lineWidth = 1;
    for (var k = 0; k <= 10; k++) { var y = Math.round(4 + (H - 8) * k / 10) + 0.5; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (var m = 0; m <= 10; m++) { var x = Math.round(W * m / 10) + 0.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    if (hist.length < 2) return;
    function pen(get, col) {
      c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath();
      hist.forEach(function (h, i) { var f = clamp(get(h), 0, 1), x = (i + 300 - hist.length) / 299 * W, y = H - 4 - f * (H - 8); i ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.stroke();
    }
    pen(function (h) { return h.sr > 0 ? Math.log10(Math.max(h.sr, 1)) / SR_MAX : 0; }, "#2456a8");
    pen(function (h) { return (Math.log10(h.ir) - IR_MIN) / (IR_MAX - IR_MIN); }, "#c22e1f");
    pen(function (h) { return h.pr / 120; }, "#3d7a3a");
  }

  window.PwrNIS = { update: update, values: vals, surMax: function () { return Math.max(surF[2], surF[3], srBlocked ? -9 : Math.max(surF[0], surF[1])); } };
})();
