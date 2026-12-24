/* 2〜10号機の「系統盤」(系統図 + 硬派配管操作)。
 * 案B(上=ワイド高密度ミミック盤 1264×400 / 下=丸計器4連・紙記録計・2段階弁操作器＋弁一覧/条件灯・調節計コンソール) + 区画ボタン列。
 * - 硬派2段階操作: ミミックの弁(または右パネルの弁行)をクリックして「選択」→ 右下コンソールの「開 / 停止 / 閉」で操作(中間開度停止・暖管微開対応)。
 * - 対象弁の駆動電源(MOV AC/DC・AOV FC/FO)・開度 %・前後差圧 ΔP・インターロック成立/阻止理由を常時表示。
 * - 4〜7号機は DEF.getSim 経由で sim を取得し、2・3・8〜10号機と完全同一フレームワークで動作する。 */
(function () {
  "use strict";
  var DEF = window.PPPipeDef;
  if (!DEF || !window.PPMimic) return;
  var defaultGetSim = new Function("return typeof sim==='undefined'?null:sim");
  function getSim() {
    if (typeof DEF.getSim === "function") return DEF.getSim();
    return defaultGetSim();
  }
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  var dwrap = $("diaWrap") || $("diagWrap") || $("diagbox"), tab = dwrap && dwrap.parentElement, tbtn = $("tabDiaBtn") || $("tabDiag") || $("tabDia");
  if (!tab || !dwrap) return;
  dwrap.classList.add("pp-dwrap");
  if (tbtn) tbtn.textContent = "系統盤";
  tab.classList.add("has-sysbar");
  var C = PPMimic.C, W = DEF.W || 1264, H = DEF.H || 400;
  var mode = "mon", sec = 0, selV = null, M = null, seq = 0, N = PPMimic.Noise(), recs = [], lastErr = "", lastErrT = 0;

  // 計装空気の区画 (js/ia-page.js)。空気作動弁のある号機だけ (10 号機は自分の圧縮空気設備を持つ)
  function aovs() {
    var sim = getSim(), sp = sim && sim.PV_SPEC, out = [];
    if (!sp || !sim.PV_HAS_IA) return out;
    Object.keys(sp).forEach(function (id) {
      if (sp[id].pwr !== "IA") return;
      var nm = "";
      DEF.pages.forEach(function (P) { (P.valves || []).forEach(function (v) { if (v[0] === id) nm = v[1]; }); });
      out.push([id, nm || (window.PPValves && PPValves.AOV_NM && PPValves.AOV_NM[id]) || String(sp[id].label || id).replace(/^(MSIV-\d) ([内外])側$/, "$1 $2"), sp[id].fail ? 1 : 0]);
    });
    var grp = [];   // 同じ種類の弁を並べる (MSIV-1〜4 → FIV-1〜4 → …)
    out.forEach(function (v) { v[3] = v[0].replace(/\d+$/, ""); if (grp.indexOf(v[3]) < 0) grp.push(v[3]); });
    out.sort(function (a, b) { return grp.indexOf(a[3]) - grp.indexOf(b[3]); });
    return out;
  }
  if (window.PPIaPage && !/\/hydro\//.test(location.pathname)) DEF.pages.push(PPIaPage.page(aovs));
  function values(st, sim) {
    var o = DEF.values(st, sim, N.n);
    if (window.PPIaPage && sim._ia) PPIaPage.fill(o, sim._ia, aovs(), N.n, function (id) { return { pos: sim.pvPos(id), go: sim.pvGo(id) }; });
    return o;
  }

  DEF.pages.forEach(function (P, i) {
    recs[i] = P.rec && P.rec.series && PPMimic.Recorder ? PPMimic.Recorder(P.rec.series) : null;
  });

  var bar = document.createElement("div");
  bar.id = "sysBar";
  bar.innerHTML = '<button data-sysmode="mon" class="sel" aria-pressed="true">全体監視</button><button data-sysmode="op" aria-pressed="false">配管操作</button>'
    + '<label class="sysSecL"><span>区画</span><select id="sysSec">'
    + DEF.pages.map(function (P, i) { return '<option value="' + i + '">' + esc(P.name) + "</option>"; }).join("") + "</select></label>"
    + '<div class="sec-tabs">' + DEF.pages.map(function (P, i) {
      return '<button type="button" class="sec-btn" data-sec="' + i + '"><i class="sdot" data-sdot="' + i + '"></i><span>' + esc(P.short || P.name) + "</span></button>";
    }).join("") + "</div>";

  var view = document.createElement("section");
  view.id = "view-pipe"; view.className = "pps-scope";
  view.innerHTML = '<div class="pp-top"><div class="pp-pages"></div><div class="pp-leg">'
    + (DEF.legend || []).map(function (a) { return '<span><i style="background:' + C[a[0]] + '"></i>' + esc(a[1]) + "</span>"; }).join("") + "</div></div>"
    + '<div class="pp-body"><div class="pp-mwrap"><div class="mm op" id="ppMimic"></div></div><div class="pp-console"></div></div>';
  tab.insertBefore(bar, tab.firstChild); tab.appendChild(view);
  var wrap = view.querySelector(".pp-mwrap"), inner = view.querySelector("#ppMimic"), cons = view.querySelector(".pp-console");

  function snapView() {
    if (window.PPEdgeMeter) PPEdgeMeter.scan(view);
    if (window.PPNeedle && PPNeedle.snap) PPNeedle.snap(view);
    if (window.PPDial && PPDial.snap) PPDial.snap(view);
    if (window.PPSMA && PPSMA.snap) PPSMA.snap(cons);
    if (window.PPBezel) PPBezel.run();
  }
  function reapplyLang() {
    if (typeof applyLang === "function" && typeof LANG !== "undefined") try { applyLang(LANG); } catch (e) {}
    if (window.PPSPageLang && typeof PPSPageLang.apply === "function") try { PPSPageLang.apply(); } catch (e) {}
  }
  function sync() {
    [].forEach.call(bar.querySelectorAll("[data-sysmode]"), function (b) {
      var on = b.dataset.sysmode === mode; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var s = $("sysSec"); s.disabled = false; s.value = String(sec);
    [].forEach.call(bar.querySelectorAll("[data-sec]"), function (b) {
      var on = mode === "op" && +b.dataset.sec === sec;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var showPipe = mode === "op";
    view.classList.toggle("act", showPipe); dwrap.style.display = showPipe ? "none" : "";
    if (!showPipe && window.PwrSysDiag) try { window.PwrSysDiag.fit(); } catch (e) {}
    if (!showPipe) ["BwrSysDiag", "SteamSysDiag", "GtccSysDiag", "HydroSysDiag", "NPSysDiag"].forEach(function (n) { if (window[n] && window[n].fit) try { window[n].fit(); } catch (e) {} });
    if (showPipe) { fit(); tick(); snapView(); }
    else if (window.PPNeedle && PPNeedle.snap) { PPNeedle.snap(dwrap); }
  }
  bar.addEventListener("click", function (e) {
    var sb = e.target.closest("[data-sec]");
    if (sb) {
      var idx = +sb.dataset.sec;
      if (mode === "op" && sec === idx) return;
      sec = idx; mode = "op"; show(sec); sync(); return;
    }
    var b = e.target.closest("[data-sysmode]"); if (!b) return;
    if (b.dataset.sysmode === mode) return;
    mode = b.dataset.sysmode; if (mode === "op") show(sec); sync();
  });
  $("sysSec").addEventListener("change", function (e) { sec = +e.target.value; mode = "op"; if (sec >= 0) show(sec); sync(); });

  function buildVctl(dCls) {
    return '<div class="pp-vctl" id="ppVctl">'
      + '<div class="pp-vctl-r1"><span class="pp-vctl-nm" id="ppVNm" data-nolang>—</span><span class="pp-vctl-pwr" id="ppVPwr" data-nolang>MOV AC</span>'
      + '<span class="pp-vctl-dp" id="ppVDp" data-nolang>ΔP 0.00</span>'
      + '<span class="' + dCls + ' pp-vctl-dig" data-nolang data-cells="3"><span id="ppVPct">0</span><small>%</small></span></div>'
      + '<div class="pp-vctl-r2"><div class="pp-vctl-btns">'
      + '<button type="button" id="ppVOpen" data-vcmd="open">開</button>'
      + '<button type="button" id="ppVStop" data-vcmd="stop">停止</button>'
      + '<button type="button" id="ppVClose" data-vcmd="close">閉</button>'
      + '<button type="button" id="ppVCrew" data-vcmd="crew">現場</button>'
      + '<button type="button" id="ppVRst" data-vcmd="reset">復帰</button>'
      + '</div><span class="pp-vctl-il" id="ppVIl" data-nolang>操作許可</span></div></div>';
  }

  function buildRight(P) {
    var ma = P.ma || [], vs = P.valves || [], lps = P.lamps || [];
    var rTitle = P.rightTitle || (ma.length ? (lps.length || vs.length ? "調節弁・弁操作" : "調節弁") : "弁 操作・条件");
    if (P.right) return '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.rightTitle) + '</span> <span class="tagplate">' + esc(P.rightPlate) + "</span></div>" + P.right(DEF.digCls || "dwin num", function (u) { return "<small>" + u + "</small>"; }) + "</div>";
    var rPlate = P.rightPlate || P.plate.replace(/1$/, "5");
    var dCls = DEF.digCls || "dwin num";
    var col1 = !!(ma.length || P.vlistCol1);
    var vctlHtml = buildVctl(dCls);
    var vHtml = vs.length ? '<div class="pp-vlist' + (col1 ? " col1" : "") + '">' + vs.map(function (v, idx) {
      var sp = !col1 && (v[2] === "span2" || (vs.length % 2 === 1 && idx === 0)) ? " span2" : "";
      return '<div class="pp-vitem' + sp + '" data-vsel="' + v[0] + '"><span class="vdot is-c" data-ppvd="' + v[0] + '"></span><span class="vnm">' + esc(v[1]) + '</span>'
        + '<span class="' + dCls + ' vdig" data-nolang data-cells="3"><span data-ppvp="' + v[0] + '">0</span><small>%</small></span></div>';
    }).join("") + "</div>" : "";
    var lHtml = lps.length ? '<div class="pp-indrow indp' + (!vs.length && !ma.length ? " no-top" : "") + '">' + lps.map(function (l) {
      return '<span class="ind sq' + (/[^ -~]{4}/.test(l[1]) ? " lw" : "") + '" data-lens="' + (l[2] || "gn") + '" data-ppi="' + l[0] + '">' + esc(l[1]) + "</span>";
    }).join("") + "</div>" : "";
    var bodyHtml = "";
    if (ma.length) {
      bodyHtml = '<div class="pp-rbody split"><div class="ma-bank" style="flex:none">' + ma.map(function (k) { return '<div class="ma" data-ma="' + k + '"></div>'; }).join("") + '</div>'
        + '<div class="pp-rcol">' + vctlHtml + vHtml + lHtml + "</div></div>";
    } else {
      bodyHtml = '<div class="pp-rbody">' + vctlHtml + vHtml + lHtml + "</div>";
    }
    return '<div class="panel"><div class="pttl"><span class="mp">' + esc(rTitle) + '</span> <span class="tagplate">' + esc(rPlate) + "</span></div>" + bodyHtml + "</div>";
  }

  function defaultSel(P) {
    var first = inner.querySelector(".vt:not([data-ctl])");
    if (P.valves && P.valves.length) {
      for (var i = 0; i < P.valves.length; i++) {
        var id = P.valves[i][0];
        var el = inner.querySelector('.vt[data-vt="' + id + '"]:not([data-ctl])');
        if (el) return id;
      }
    }
    return first ? first.dataset.vt : null;
  }

  function show(i) {
    var P = DEF.pages[i], pw = P.W || W, ph = P.H || H;
    var seams = P.seams || [Math.round(pw / 3), Math.round(pw * 2 / 3)];
    M = PPMimic(pw, ph, { seams: seams }); P.build(M); inner.innerHTML = M.html(); M.bind(inner);
    inner.style.width = pw + "px"; inner.style.height = ph + "px";
    [].forEach.call(inner.querySelectorAll(".vt"), function (g) {
      g.id = "pv-" + g.dataset.vt;
      if (g.hasAttribute("data-ctl")) return;
      g.setAttribute("role", "button"); g.setAttribute("tabindex", "0");
      g.setAttribute("aria-label", g.dataset.vt);
    });
    selV = defaultSel(P);
    lastErr = "";
    view.setAttribute("data-mp-grp", P.grp || "T");
    var ids = [], dCls = DEF.digCls || "dwin num";
    var nMa = (P.ma || []).length;
    cons.className = "pp-console" + (nMa >= 5 ? " has-ma7" : nMa === 3 ? " has-ma3" : nMa > 0 ? " has-ma1" : "");

    var dialPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.dialTitle || "系統 主要計器") + '</span> <span class="tagplate">' + esc(P.plate) + '</span></div><div class="pp-dials">'
      + P.dials.map(function (d) {
        var id = "ppD" + (++seq); ids.push([id, d[2]]); d.dom = id;
        return '<div class="pp-dl"><span class="lab">' + esc(d[1]) + '</span><svg id="' + id + '"></svg><span class="' + dCls + ' pp-dw" data-nolang data-cells="' + d[4] + '"><span data-ppv="' + d[0] + '">' + (0).toFixed(d[5] || 0) + '</span><small>' + esc(d[3]) + "</small></span></div>";
      }).join("") + "</div></div>";

    var recPanel = "";
    if (P.rec && P.rec.series && nMa < 5) {
      recPanel = '<div class="panel"><div class="pttl"><span class="mp">' + esc(P.rec.title || "系統 記録計") + '</span> <span class="tagplate">' + esc(P.rec.plate || P.plate.replace(/1$/, "9")) + '</span></div>'
        + '<div class="pp-rleg">' + P.rec.series.map(function (s) { return '<span><i style="background:' + s[4] + '"></i>' + esc(s[1]) + "</span>"; }).join("") + '</div>'
        + '<div class="pp-rbox"><canvas class="pp-rec-cv"></canvas></div></div>';
    }

    cons.innerHTML = dialPanel + recPanel + buildRight(P);
    ids.forEach(function (a) { PPDial.fill(a[0], a[1]); });
    if (window.PPSMA) PPSMA.scan(cons);
    reapplyLang();
    fit();
    tick();
    snapView();
  }

  function fit() {
    if (!view.classList.contains("act") || sec < 0) return;
    var P = DEF.pages[sec], pw = P.W || W, ph = P.H || H;
    var rw = wrap.clientWidth, rh = wrap.clientHeight; if (!rw || !rh) return;
    var k = Math.min(rw / pw, rh / ph);
    inner.style.width = pw + "px"; inner.style.height = ph + "px";
    inner.style.left = ((rw - pw * k) / 2).toFixed(1) + "px";
    inner.style.top = ((rh - ph * k) / 2).toFixed(1) + "px";
    inner.style.transform = "scale(" + k.toFixed(4) + ")";
    var rcv = cons.querySelector(".pp-rec-cv");
    if (rcv && recs[sec]) recs[sec].draw(rcv);
  }
  addEventListener("resize", fit);

  function selectValve(id) {
    if (!id) return;
    var el = inner.querySelector('.vt[data-vt="' + id + '"]');
    if (el && el.hasAttribute("data-ctl")) return;
    selV = id;
    lastErr = "";
    if (window.RbmkSound && RbmkSound.beep) RbmkSound.beep();
    tick();
  }

  function execCmd(op, vid) {
    var sim = getSim(), target = vid || selV;
    if (!sim || !target) return;
    if (!vid && window.RbmkSound && RbmkSound.beep) RbmkSound.beep();
    var err = null, iac = /^iac([AB])$/.exec(target);
    if (iac) {
      if (op !== "stop" && sim.iaCmd) sim.iaCmd(iac[1] === "B" ? 1 : 0, op === "open");
    } else if (op === "crew") {
      err = sim.crewCmd ? sim.crewCmd(target) : null;
    } else if (op === "reset") {
      err = sim.tqReset ? sim.tqReset(target) : null;
    } else if (DEF.cmd) {
      err = DEF.cmd(target, op, sim);
    } else if (sim.pv && sim.pv[target]) {
      if (op === "open") err = sim.valveCmd(target, true);
      else if (op === "close") err = sim.valveCmd(target, false);
      else if (op === "stop" && sim.valveStop) err = sim.valveStop(target);
    } else if (DEF.tap && op !== "stop") {
      DEF.tap(target, sim, op);
    }
    if (!vid || target === selV) {
      if (typeof err === "string" && err) { lastErr = err; lastErrT = Date.now(); }
      else { lastErr = ""; }
    }
    tick();
  }

  function groupOfValve(id) {
    for (var i = 0; i < DEF.pages.length; i++) {
      var P = DEF.pages[i];
      if ((P.secValves && P.secValves.indexOf(id) >= 0) || (P.valves && P.valves.some(function (v) { return v[0] === id; }))) {
        return P.grp || "T";
      }
    }
    return (DEF.pages[sec] && DEF.pages[sec].grp) || "T";
  }

  inner.addEventListener("click", function (e) {
    var t = e.target.closest(".vt");
    if (t && !t.hasAttribute("data-ctl")) selectValve(t.dataset.vt);
  });
  inner.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target.closest && e.target.closest(".vt"); if (!t || t.hasAttribute("data-ctl")) return;
    e.preventDefault(); selectValve(t.dataset.vt);
  });
  cons.addEventListener("click", function (e) {
    var cb = e.target.closest("[data-vcmd]");
    if (cb) { execCmd(cb.dataset.vcmd, cb.dataset.vid); return; }
    var vi = e.target.closest("[data-vsel]");
    if (vi) { selectValve(vi.dataset.vsel); }
  });
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest(".langbtn,[data-lang]")) setTimeout(tick, 0);
  });

  function vClass(v) {
    if (typeof v !== "object" || v == null) v = { pos: v ? 1 : 0 };
    return v.go != null ? (v.go ? "go-o" : "go-c") : (v.pos > 0.98 ? "is-o" : (v.pos < 0.02 ? "is-c" : "is-m"));
  }
  function vPct(v) {
    if (typeof v !== "object" || v == null) return v ? 100 : 0;
    return Math.round(Math.max(0, Math.min(1, v.pos || 0)) * 100);
  }
  function labelOf(P, id, info) {
    if (info && info.label && info.label !== id) return info.label;
    var found = (P.valves || []).filter(function (vr) { return vr[0] === id; })[0];
    return found ? found[1] : id;
  }
  function tr(s) {
    return (window.PPValves && PPValves.tr) ? PPValves.tr(s) : String(s || "");
  }

  function updateVctl(P, st, sim, V) {
    var vctl = $("ppVctl"); if (!vctl) return;
    if (!selV) { vctl.style.opacity = "0.55"; return; }
    vctl.style.opacity = "";
    var info = (DEF.valveInfo && DEF.valveInfo(selV, st, sim)) || (sim.pvInfo && sim.pvInfo(selV)) || null;
    var q = info ? { pos: info.pos, go: info.go } : V[selV];
    var pct = vPct(q);
    var nmEl = $("ppVNm"), pwrEl = $("ppVPwr"), dpEl = $("ppVDp"), pctEl = $("ppVPct"), ilEl = $("ppVIl");
    var bO = $("ppVOpen"), bS = $("ppVStop"), bC = $("ppVClose");
    var nm = tr(labelOf(P, selV, info));
    if (nmEl && nmEl.textContent !== nm) nmEl.textContent = nm;
    var pwrTxt = "MOV AC", pwrLost = false;
    if (info) {
      if (info.pwr === "DC") pwrTxt = "MOV DC";
      else if (info.pwr === "IA") pwrTxt = info.fail ? "AOV FO" : "AOV FC";
      else if (info.pwr === "MAN") pwrTxt = "MAN";
      pwrLost = !!info.powerLost;
    }
    if (pwrEl) {
      if (pwrEl.textContent !== pwrTxt) pwrEl.textContent = pwrTxt;
      pwrEl.classList.toggle("lost", pwrLost);
    }
    if (dpEl) {
      if (info && info.dp != null && isFinite(info.dp)) {
        var u = info.dpUnit || "MPa";
        var dpt = "ΔP " + (u === "MPa" ? info.dp.toFixed(2) : Math.round(info.dp)) + u;
        if (dpEl.textContent !== dpt) dpEl.textContent = dpt;
        dpEl.style.display = "";
        dpEl.classList.toggle("hi", (u === "MPa" && info.dp > 0.5) || (u === "m" && info.dp > 5));
      } else {
        dpEl.style.display = "none";
      }
    }
    if (pctEl && pctEl.textContent !== String(pct)) pctEl.textContent = String(pct);
    var go = q && typeof q === "object" ? q.go : null;
    if (bO) { bO.className = (go === 1 ? "on-o blk" : (go == null && pct >= 98 ? "on-o" : "")); }
    if (bC) { bC.className = (go === 0 ? "on-c blk" : (go == null && pct <= 2 ? "on-c" : "")); }
    if (bS) { bS.className = (go == null && pct > 2 && pct < 98 ? "on-m" : ""); }
    var bR = $("ppVRst"); if (bR) bR.className = info && info.ot ? "on-m blk" : "";
    var bW = $("ppVCrew");
    if (bW) bW.className = info && info.crew ? (info.crew === "at" ? "on-m" : "on-m blk") : "";
    if (ilEl) {
      var msg = "操作許可", cls = "pp-vctl-il", lastErrOn = lastErr && Date.now() - lastErrT < 5000;
      if (info && info.ot) { msg = "過トルク トリップ中 (復帰要)"; cls += " err"; }
      else if (info && info.stuck) { msg = "故障: 弁固着"; cls += " err"; }
      else if (info && info.crew === "at" && go == null) { msg = lastErrOn ? "阻止: " + lastErr : "現場 手動ハンドル 操作可"; if (lastErrOn) cls += " ng"; }
      else if (info && info.crew === "at") { msg = "手動 " + (go === 1 ? "開" : "閉") + "動作中 (" + pct + "%)"; }
      else if (info && info.crew === "go") { msg = "現場員 移動中"; }
      else if (info && info.powerLost) { msg = info.powerLost; cls += " err"; }
      else if (lastErr && Date.now() - lastErrT < 5000) { msg = "阻止: " + lastErr; cls += " ng"; }
      else if (info && info.lockOpen && pct < 98) { msg = "開阻止: " + info.lockOpen; cls += " ng"; }
      else if (info && info.lockClose && pct > 2) { msg = "閉阻止: " + info.lockClose; cls += " ng"; }
      else if (go === 1) { msg = "開動作中 (" + pct + "%)"; }
      else if (go === 0) { msg = "閉動作中 (" + pct + "%)"; }
      else if (pct > 2 && pct < 98) { msg = "中間保持 (" + pct + "%)"; }
      var trMsg = tr(msg);
      if (ilEl.textContent !== trMsg) { ilEl.textContent = trMsg; ilEl.title = trMsg; }
      if (ilEl.className !== cls) ilEl.className = cls;
    }
    [].forEach.call(cons.querySelectorAll(".pp-vitem[data-vsel]"), function (el) {
      el.classList.toggle("sel", el.dataset.vsel === selV);
    });
  }

  function tick() {
    var sim = getSim(); if (!sim) return;
    var st = sim.getState ? sim.getState() : null; if (!st) return;
    N.step(st.t || 0);
    var o = values(st, sim);
    var rvals = Object.assign({}, o.dial || {}, o.rec || {});
    for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(st.t || 0, rvals);
    var V = o.v || {};
    DEF.pages.forEach(function (P, pi) {
      var dot = bar.querySelector('[data-sdot="' + pi + '"]'); if (!dot) return;
      var list = P.secValves || (P.valves || []).map(function (a) { return a[0]; });
      var mv = false, op = false;
      list.forEach(function (id) {
        var q = V[id]; if (q == null) return;
        if (typeof q === "object") { if (q.go != null) mv = true; if ((q.pos || 0) > 0.05) op = true; }
        else if (q) op = true;
      });
      var cls = "sdot" + (mv ? " mv" : op ? " op" : "");
      if (dot.className !== cls) dot.className = cls;
    });
    if (sec < 0 || !M || !view.classList.contains("act")) return;
    o.sel = selV;
    M.set(o);
    var P = DEF.pages[sec];
    P.dials.forEach(function (d) {
      var v = (o.dial && o.dial[d[0]]) || 0; PPDial.set(d.dom, v);
      var el = cons.querySelector('[data-ppv="' + d[0] + '"]'), t = d[5] ? v.toFixed(d[5]) : String(Math.round(v));
      if (el && el.textContent !== t) el.textContent = t;
    });
    if (P.ia) PPIaPage.buttons(cons, sim._ia);
    (P.ia ? aovs().map(function (a) { return ["ia_" + a[0]]; }) : P.valves || []).forEach(function (vr) {
      var q = V[vr[0]];
      var dot = cons.querySelector('[data-ppvd="' + vr[0] + '"]');
      if (dot) { var c = "vdot " + vClass(q); if (dot.className !== c) dot.className = c; }
      var el = cons.querySelector('[data-ppvp="' + vr[0] + '"]');
      if (el) { var t = String(vPct(q)); if (el.textContent !== t) el.textContent = t; }
    });
    updateVctl(P, st, sim, V);
    var ind = o.ind || {};
    (P.ia ? [["iaLow"], ["iaLost"], ["iaStby"]] : P.lamps || []).forEach(function (lr) {
      var el = cons.querySelector('[data-ppi="' + lr[0] + '"]'); if (!el) return;
      var q = ind[lr[0]], on = q && typeof q === "object" ? !!q.on : !!q, bl = !!(q && typeof q === "object" && q.blink);
      if (el.classList.contains("on") !== on) el.classList.toggle("on", on);
      if (el.classList.contains("blink") !== bl) el.classList.toggle("blink", bl);
    });
    var rcv = cons.querySelector(".pp-rec-cv");
    if (rcv && recs[sec]) recs[sec].draw(rcv);
  }
  setInterval(function () {
    var sim = getSim(); if (!sim) return;
    if (tab.style.display !== "none" && tab.offsetParent !== null) tick();
    else {
      var st = sim.getState ? sim.getState() : null;
      if (st && (st.t || 0) !== (tick._bgT == null ? -1 : tick._bgT)) {
        tick._bgT = st.t || 0;
        N.step(st.t || 0);
        var o = values(st, sim);
        var rv = Object.assign({}, o.dial || {}, o.rec || {});
        for (var ri = 0; ri < recs.length; ri++) if (recs[ri]) recs[ri].push(st.t || 0, rv);
      }
    }
  }, 200);
  window.PPPipe = {
    v: function (sim, id) { return { pos: sim.pvPos(id), go: sim.pvGo(id) }; },
    fit: fit, tick: tick, show: show, select: selectValve, cmd: execCmd,
    sel: function () { return selV; },
    exec: function (id, op) { execCmd(op, id); },
    groupOfValve: groupOfValve,
    mode: function (m, s) { if (s != null) sec = s; mode = m || mode; if (mode === "op") show(sec); sync(); }
  };
})();
