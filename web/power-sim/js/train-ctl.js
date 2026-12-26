/* 訓練用の操作(故障の発生・外部電源・自動記録へ戻る)を「設定」の窓の「訓練」の欄に出す(2〜10号機)。
 * 2026-12-26 ユーザーの指示: 実際の制御盤に無い物なので、盤(72-01・61-01 など)には出さない。
 * 元のボタンは画面に出さずに残してある(#trainCtl)。ここはそれを押すだけなので、役割の関門・マルチプレイの送り方・保存は今までと同じ。 */
(function () {
  "use strict";
  var host = function () { return document.getElementById("trainCtl"); };
  function q(sel) { var h = host(); return h && h.querySelector(sel); }
  function lit(b) { return !!b && /(^| )(on|sel|lit)( |$)/.test(b.className); }
  function shut(b) { return !b || b.disabled || b.classList.contains("mp-lock") || b.classList.contains("nogo"); }
  // 計算の状態。灯は表示中のタブの分しか描かれないので、状態の方を見る
  function now() {
    var b = window.__pwrBop || window.__bwrBop || window.__steamBop || window.__gtccBop || window.__hydroBop, bs = null, k;
    try { bs = b && b.getState(); } catch (e) {}
    if (!bs) {
      var f = window.bn800Sim || window.candu6Sim || window.vverSim || window.gthtrSim, m = f && f();
      return m ? { mal: !!m.pvMalf, snaps: [], loop: null } : null;
    }
    var o = { mal: !!bs.malfunctions, snaps: bs.snapshots || [], loop: null };
    for (k in bs) if (bs[k] && typeof bs[k].loopLost === "boolean") { o.loop = bs[k].loopLost; break; }
    return o;
  }
  var seq = 0;
  // 2 つから選ぶ欄。pair = [[探し方, 名前], …]
  function radio(ja, en, ru, pair, st) {
    return function (T) {
      var bs = pair.map(function (p) { return q(p[0]); }); if (!bs[0] || !bs[1]) return null;
      var row = document.createElement("div"), lab = document.createElement("span"), grp = document.createElement("span"), nm = "w7t" + (++seq), inp = [];
      row.className = "w7row"; lab.className = "w7l"; lab.textContent = T(ja, en, ru); grp.className = "w7grp"; grp.setAttribute("role", "radiogroup"); grp.setAttribute("aria-label", lab.textContent);
      row.appendChild(lab); row.appendChild(grp);
      function on(i) { var n = now(), v = n && n[st]; return typeof v === "boolean" ? v === (i === (st === "mal" ? 0 : 1)) : lit(bs[i]); }
      function sync() { inp.forEach(function (x, i) { x.checked = on(i); x.disabled = shut(bs[i]); }); }
      pair.forEach(function (p, i) {
        var l = document.createElement("label"), x = document.createElement("input"), m = document.createElement("i"), t = document.createElement("span");
        l.className = "w7r"; x.type = "radio"; x.name = nm; t.textContent = T(p[1], p[2], p[3]); l.appendChild(x); l.appendChild(m); l.appendChild(t); grp.appendChild(l); inp.push(x);
        x.addEventListener("change", function () { if (x.checked && !on(i)) bs[i].click(); setTimeout(sync, 400); });
      });
      return { g: "train", el: row, sync: sync };
    };
  }
  function clock(t) { t = Math.floor(t || 0); function p(x) { return (x < 10 ? "0" : "") + x; } return p(Math.floor(t / 3600)) + ":" + p(Math.floor(t / 60) % 60) + ":" + p(t % 60); }
  function rewind(T) {
    var src = document.getElementById("rewSel"), go = document.getElementById("btnRewind"); if (!src || !go || !host() || !host().contains(src)) return null;
    var row = document.createElement("div"), lab = document.createElement("label"), wrap = document.createElement("span"), s = document.createElement("select"), b = document.createElement("button");
    row.className = "w7row"; lab.className = "w7l"; lab.textContent = T("自動記録", "Auto record", "Автозапись"); s.id = "w7rew"; lab.setAttribute("for", s.id); wrap.className = "w7sel"; wrap.appendChild(s);
    b.type = "button"; b.className = "w7b"; b.textContent = T("戻る", "Go back", "Вернуться");
    row.appendChild(lab); row.appendChild(wrap); row.appendChild(b);
    var sig = "";
    function sync() {
      var n = now(), L = n ? n.snaps : [], h = L.map(function (x) { return '<option value="' + x.idx + '">' + clock(x.t) + "</option>"; }).join("") || '<option value="">' + T("5分経過後に自動記録", "Recorded every 5 min", "Запись каждые 5 мин") + "</option>";
      b.disabled = shut(go) || !L.length;
      if (h !== sig && document.activeElement !== s) { sig = h; s.innerHTML = h; s.selectedIndex = Math.max(0, L.length - 1); }
    }
    b.addEventListener("click", function () { src.innerHTML = s.innerHTML; src._cnt = -1; src.value = s.value; go.click(); setTimeout(sync, 200); });
    return { g: "train", el: row, sync: sync };
  }
  // 現場員の派遣: 押すと、配管操作の図で次に押した弁へ向かう。派遣中に押すと引き揚げる
  function crew(T) {
    var src = function () { return document.querySelector('[data-vsv="crew"]'); };
    var row = document.createElement("div"), lab = document.createElement("span"), st = document.createElement("span"), b = document.createElement("button");
    row.className = "w7row"; lab.className = "w7l"; lab.textContent = T("現場員", "Field crew", "Обходчик"); b.type = "button"; b.className = "w7b"; st.style.marginLeft = "8px";
    row.appendChild(lab); row.appendChild(b); row.appendChild(st);
    function sync() {
      var s = src(), here = !!(s && s.closest(".pp-vsv") && s.closest(".pp-vsv").offsetParent), out = !!(s && s.dataset.vcmd), arm = !!(s && !out && s.classList.contains("on"));
      row.hidden = !s; b.disabled = !here || shut(s);
      b.textContent = T("出動", "Send", "Послать");
      st.textContent = !here ? T("配管操作の画面で使う", "Use on the piping screen", "На экране трубопроводов") : out ? T("派遣中(もう一度押すと引き揚げ)", "Out (press again to recall)", "На месте (ещё раз: отозвать)") : arm ? T("行き先の弁を図で押す", "Click the valve on the diagram", "Выберите арматуру на схеме") : "";
    }
    b.addEventListener("click", function () { var s = src(); if (s) s.click(); setTimeout(sync, 300); });
    return { g: "train", el: row, sync: sync };
  }
  function start() {
    if (!window.PPSWin || !PPSWin.addSettingsRow) return;
    PPSWin.addSettingsRow(crew);
    if (!host()) return;
    PPSWin.addSettingsRow(radio("偶発故障", "Random faults", "Отказы", [['[data-bo="malOn"],#malOn', "入", "On", "Вкл."], ['[data-bo="malOff"],#malOff', "切", "Off", "Выкл."]], "mal"));
    PPSWin.addSettingsRow(radio("外部電源", "Offsite power", "Внешняя сеть", [['[data-bact="loop-ok"]', "通常", "Normal", "Норма"], ['[data-bact="loop-lost"]', "喪失", "Lost", "Потеря"]], "loop"));
    PPSWin.addSettingsRow(rewind);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(start, 0); }); else start();
})();
