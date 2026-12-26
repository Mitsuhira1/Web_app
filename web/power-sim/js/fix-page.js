/* 4〜7号機の「現場報告」(61-01)。弁・ポンプの故障の連絡票と作業依頼、偶発故障の入/切。
 * 計算は js/plants/pipe-valves.js (sim._mt)。見た目は css/field-report.css (ほかの号機と同じ様式)。 */
(function () {
  "use strict";
  var N = 12, sel = null;
  function put(el, t) { if (el && el.textContent !== t) el.textContent = t; }
  function hms(t) { t = Math.floor(t || 0); function p(x) { return (x < 10 ? "0" : "") + x; } return p(Math.floor(t / 3600)) + ":" + p(Math.floor(t / 60) % 60) + ":" + p(t % 60); }
  window.PPFix = {
    html: function (ttl, unit) {
      var r = "";
      for (var i = 1; i <= N; i++) r += '<div class="logrow"><span class="c-no">' + (i < 10 ? "0" : "") + i + '</span><span class="c-tm"></span><span class="c-eq"></span><span class="c-st"><span class="stx"></span><span class="rem"></span></span><span class="c-se"><i class="stamp"></i></span></div>';
      return '<div class="panel rep-panel fixrep">' + 
        '<div class="fixbar"><div class="fixl">' + ttl("現場報告", "61-01") + '<div class="repbar"><span class="repbar-t">対象:</span><span id="repTgtNo"></span><span id="repTgtNm">未対応報告なし</span></div></div>' +
        '<div class="pps-cells"><div><span class="lab">修理</span><span class="brow"><button id="repReq" data-bact="work-req-0">作業 依頼</button></span></div>' +
        '<div id="trainCtl" style="display:none !important"><span class="lab">偶発故障</span><span class="brow b2"><button data-bact="mal-on" id="malOn" data-lens="am">入</button><button data-bact="mal-off" id="malOff">切</button></span></div></div></div>' +
        '<div class="logholder"><div class="logsheet"><div class="loghead"><div class="logtitle"><span>現場機器異常連絡票（運転日誌）</span><span class="logform">様式 保-61-01</span></div>' +
        '<div class="logmeta"><span>号機:<b>' + unit + '</b></span><span>担当直:<b>第2直 保修班</b></span><span>件数:<b id="repCnt">0/12</b></span></div></div>' +
        '<div class="logth"><span class="c-no">No.</span><span class="c-tm">時刻</span><span class="c-eq">機器</span><span class="c-st">状態・故障内容</span><span class="c-se">検印</span></div>' +
        '<div class="logrows" id="repBody">' + r + '</div></div></div></div>';
    },
    act: function (sim, a) {
      var m;
      if (a === "mal-on" || a === "mal-off") { sim.pvMalf = a === "mal-on"; return true; }
      if ((m = /^work-req-(\d+)$/.exec(a))) return sim.workReq(+m[1]);
      return null;
    },
    draw: function (sim) {
      var b = document.getElementById("repBody"); if (!b) return;
      document.getElementById("malOn").classList.toggle("on", !!sim.pvMalf); document.getElementById("malOff").classList.toggle("on", !sim.pvMalf);
      if (!b.offsetParent) return;
      if (!b._on) { b._on = 1; b.addEventListener("click", function (e) { var r = e.target.closest("[data-rep]"); if (r) sel = +r.dataset.rep; }); }
      var mt = sim._mt || { reports: [] }, reps = mt.reports, tgt = null;
      reps.forEach(function (r) { if (r.id === sel) tgt = r; });
      if (!tgt) reps.forEach(function (r) { if (!tgt && r.st === "new") tgt = r; });
      put(document.getElementById("repCnt"), reps.length + "/" + N);
      put(document.getElementById("repTgtNo"), tgt ? "#" + (tgt.id < 10 ? "0" : "") + tgt.id : "");
      put(document.getElementById("repTgtNm"), tgt ? tgt.name + " / " + tgt.msg : "未対応報告なし");
      var q = document.getElementById("repReq"), a = "work-req-" + (tgt ? tgt.id : 0); if (q.dataset.bact !== a) q.dataset.bact = a;
      for (var i = 0; i < N; i++) {
        var row = b.children[i], r = reps[i], c = "logrow" + (r ? " has st-" + r.st + (tgt === r ? " sel" : "") : "");
        if (row.className !== c) row.className = c;
        if (r) row.dataset.rep = r.id; else row.removeAttribute("data-rep");
        put(row.querySelector(".c-tm"), r ? hms(r.t) : ""); put(row.querySelector(".c-eq"), r ? r.name : "");
        put(row.querySelector(".stx"), r ? r.msg : ""); put(row.querySelector(".rem"), r && r.st === "fixing" ? Math.ceil(r.left / 60) + "m" : "");
        var st = "stamp" + (r && r.st === "fixing" ? " wip" : r && r.st === "done" ? " done" : ""), s = row.querySelector(".stamp"); if (s.className !== st) s.className = st;
      }
    }
  };
})();
